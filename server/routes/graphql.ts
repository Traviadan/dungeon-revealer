import { Router, static as expressStatic } from "express";
import path from "path";
import fs from "fs-extra";
import { EventEmitter } from "events";
import type { Server as IOServer, Socket as IOSocket } from "socket.io";
import { createPubSub, map } from "@graphql-yoga/subscription";
import { flow } from "fp-ts/lib/function";
import { schema, GraphQLContextType, PubSubConfig } from "../graphql";
import { createPlayerViews } from "../player-view";
import { createChat } from "../chat";
import { createUser } from "../user";
import type { Database } from "sqlite";
import type {
  SocketSessionStore,
  SocketSessionRecord,
} from "../socket-session-store";
import {
  ExecutionResult,
  GraphQLError,
  subscribe as originalSubscribe,
  validate as originalValidate,
} from "graphql";
import { pipeline } from "stream";
import { promisify } from "util";
import { registerSocketIOGraphQLServer } from "@n1ru4l/socket-io-graphql-server";
import { InMemoryLiveQueryStore } from "@n1ru4l/in-memory-live-query-store";
import { applyLiveQueryJSONDiffPatchGenerator } from "@n1ru4l/graphql-live-query-patch-jsondiffpatch";
import { isAsyncIterable } from "@n1ru4l/push-pull-async-iterable-iterator";
import { createSplashImageState } from "../splash-image-state";
import { createTokenImageUploadRegister } from "../token-image-lib";
import type { Maps } from "../maps";
import { createMapImageUploadRegister } from "../map-lib";
import type { Settings } from "../settings";
import type { AccessControl } from "../access-control";
import { userFileHeaders } from "../user-file-headers";

const pipelineAsync = promisify(pipeline);

type MaybePromise<T> = Promise<T> | T;

type UploadRegisterRecord = {
  fileExtension: string;
  isUploaded: boolean;
};

/**
 * Clients can also send a document AST instead of a string.
 * Validating a malformed AST throws, which would otherwise stop the whole server.
 */
const validate: typeof originalValidate = (...args) => {
  try {
    return originalValidate(...args);
  } catch (err) {
    return [new GraphQLError("Invalid document.")];
  }
};

type Dependencies = {
  roleMiddleware: any;
  socketSessionStore: SocketSessionStore;
  db: Database;
  socketServer: IOServer;
  fileStoragePath: string;
  publicUrl: string;
  maps: Maps;
  settings: Settings;
  emitter: EventEmitter;
  accessControl: AccessControl;
};

export default ({
  socketServer,
  socketSessionStore,
  db,
  fileStoragePath,
  publicUrl,
  maps,
  settings,
  emitter,
  accessControl,
}: Dependencies) => {
  const pubSub = createPubSub<PubSubConfig>();

  const chat = createChat({ pubSub });

  const user = createUser({
    sendUserConnectedMessage: ({ name }) =>
      chat.addOperationalMessage({ content: `**${name}** connected.` }),
    sendUserDisconnectedMessage: ({ name }) =>
      chat.addOperationalMessage({ content: `**${name}** disconnected.` }),
    pubSub,
  });

  const playerViews = createPlayerViews({ pubSub });

  const splashImageState = createSplashImageState();

  const router = Router();

  const getSession = (socket: IOSocket): SocketSessionRecord => {
    const session = socketSessionStore.get(socket);
    if (!session) {
      throw new Error("Unexpected error occurred. WebSocket has no session.");
    }
    return session;
  };

  const liveQueryStore = new InMemoryLiveQueryStore();

  emitter.on("invalidate", (ev) => {
    liveQueryStore.invalidate(ev);
  });

  const tokenImageUploadRegister = createTokenImageUploadRegister();
  const mapImageUploadRegister = createMapImageUploadRegister();

  const graphQLErrorLogger = (result: ExecutionResult): ExecutionResult => {
    if (result.errors) {
      for (const error of result.errors) {
        console.error(error.originalError);
      }
    }

    return result;
  };

  const applyExecuteMiddleware =
    <T>(apply: (target: T) => MaybePromise<T>) =>
    (
      input: MaybePromise<AsyncIterableIterator<T> | T>
    ): MaybePromise<AsyncIterableIterator<T> | T> => {
      const handler = (
        result: AsyncIterableIterator<T> | T
      ): AsyncIterableIterator<T> | MaybePromise<T> => {
        if (isAsyncIterable(result)) {
          return map(apply)(result);
        } else {
          return apply(result);
        }
      };
      return input instanceof Promise ? input.then(handler) : handler(input);
    };

  const execute = flow(
    liveQueryStore.execute,
    applyExecuteMiddleware(graphQLErrorLogger),
    applyLiveQueryJSONDiffPatchGenerator
  );

  const subscribe = flow(
    originalSubscribe,
    applyExecuteMiddleware(graphQLErrorLogger)
  );

  const socketIOGraphQLServer = registerSocketIOGraphQLServer({
    socketServer,
    isLazy: true,
    getParameter: ({ socket }) => {
      const contextValue: GraphQLContextType = {
        chat,
        user,
        db,
        session: getSession(socket),
        liveQueryStore,
        splashImageState,
        socket,
        socketServer,
        pubSub,
        fileStoragePath,
        tokenImageUploadRegister,
        publicUrl,
        maps,
        playerViews,
        mapImageUploadRegister,
        settings,
        accessControl,
      };

      return {
        execute,
        validate,
        subscribe: subscribe as any,
        graphQLExecutionParameter: {
          schema,
          contextValue: contextValue,
        },
      };
    },
  });

  // TODO: this should definitely be moved somewhere else
  router.put("/files/:directory/:fileName", async (req, res) => {
    const { directory, fileName } = req.params;
    const registers: Record<
      string,
      undefined | Map<string, UploadRegisterRecord>
    > = {
      "token-image": tokenImageUploadRegister,
      "map-image": mapImageUploadRegister,
    };
    const [id] = fileName.split(".");
    const record = registers[directory]?.get(id);

    // An upload url can only be used once and only for the file that was requested by the DM.
    if (
      !record ||
      record.isUploaded ||
      fileName !== `${id}.${record.fileExtension}` ||
      path.basename(fileName) !== fileName
    ) {
      req.resume();
      res.status(401).send("Error");
      return;
    }

    record.isUploaded = true;
    const targetPath = path.join(fileStoragePath, directory, fileName);
    try {
      await fs.mkdirp(path.dirname(targetPath));
      await pipelineAsync(req, fs.createWriteStream(targetPath));
      res.send("Done.");
    } catch (err) {
      console.error(err);
      await fs.remove(targetPath).catch(console.error);
      // allow trying again after a failed upload
      record.isUploaded = false;
      if (!res.headersSent) {
        res.status(500).send("Error");
      }
    }
  });

  router.use(
    "/files",
    expressStatic(fileStoragePath, {
      maxAge: "1y",
      setHeaders: (res) => {
        for (const [name, value] of Object.entries(userFileHeaders)) {
          res.setHeader(name, value);
        }
      },
    })
  );

  return { router, socketIOGraphQLServer };
};
