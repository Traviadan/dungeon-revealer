import { createTypesFactory } from "gqtx";
import type { Socket as IOSocket, Server as IOServer } from "socket.io";
import type { ChatPubSubConfig, createChat } from "../chat";
import type { createUser, UserPubSubConfig } from "../user";
import type { PubSub } from "@graphql-yoga/subscription";
import type { TokenImageUploadRegister } from "../token-image-lib";
import type { MapImageUploadRegister, MapPubSubConfig } from "../map-lib";
import type { NotesPubSubConfig } from "../notes-lib";
import type { PlayerViewPubSubConfig, PlayerViews } from "../player-view";

import type { SocketSessionRecord } from "../socket-session-store";
import type { Database } from "sqlite";
import type { InMemoryLiveQueryStore } from "@n1ru4l/in-memory-live-query-store";
import type { SplashImageState } from "../splash-image-state";
import type { Maps } from "../maps";
import type { Settings } from "../settings";
import type { AccessControl } from "../access-control";

export type PubSubConfig = MapPubSubConfig &
  UserPubSubConfig &
  NotesPubSubConfig &
  PlayerViewPubSubConfig &
  ChatPubSubConfig;

export type GraphQLContextType = {
  chat: ReturnType<typeof createChat>;
  user: ReturnType<typeof createUser>;
  db: Database;
  session: SocketSessionRecord;
  liveQueryStore: InMemoryLiveQueryStore;
  splashImageState: SplashImageState;
  socket: IOSocket;
  socketServer: IOServer;
  pubSub: PubSub<PubSubConfig>;
  publicUrl: string;
  tokenImageUploadRegister: TokenImageUploadRegister;
  mapImageUploadRegister: MapImageUploadRegister;
  fileStoragePath: string;
  maps: Maps;
  playerViews: PlayerViews;
  settings: Settings;
  accessControl: AccessControl;
};

// This must live in its own module, as the modules folder and the schema would otherwise import each other.
export const t = createTypesFactory<GraphQLContextType>();
