import * as fs from "fs-extra";
import * as http from "http";
import * as os from "os";
import * as path from "path";
import type { AddressInfo } from "net";
import { io, Socket } from "socket.io-client";
import { createSocketIOGraphQLClient } from "@n1ru4l/socket-io-graphql-client";
import { bootstrapServer } from "./server";

const DM = "dm-password";
const PC = "pc-password";

let directory: string;
let port: number;
let server: http.Server;
let closeServer: () => Promise<void>;
let logs: Array<string>;
const sockets: Array<Socket> = [];

type Response = {
  status: number;
  headers: http.IncomingHttpHeaders;
  text: string;
  json: any;
};

const request = (
  method: string,
  url: string,
  options: {
    password?: string;
    body?: string | Buffer;
    json?: unknown;
    headers?: Record<string, string>;
  } = {}
) =>
  new Promise<Response>((resolve, reject) => {
    const body =
      options.json === undefined ? options.body : JSON.stringify(options.json);
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        method,
        path: url,
        agent: false,
        headers: {
          ...(options.password
            ? { authorization: `Bearer ${options.password}` }
            : {}),
          ...(options.json === undefined
            ? {}
            : { "content-type": "application/json" }),
          ...(body === undefined
            ? {}
            : { "content-length": String(Buffer.byteLength(body)) }),
          ...options.headers,
        },
      },
      (res) => {
        const chunks: Array<Buffer> = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString();
          let json: any = null;
          try {
            json = JSON.parse(text);
          } catch {}
          resolve({
            status: res.statusCode!,
            headers: res.headers,
            text,
            json,
          });
        });
      }
    );
    req.on("error", reject);
    req.end(body);
  });

const upload = (
  url: string,
  file: { name: string; content: string } | null,
  { terminate = true } = {}
) =>
  request("POST", url, {
    password: DM,
    headers: { "content-type": "multipart/form-data; boundary=XXX" },
    body:
      "--XXX\r\n" +
      (file
        ? `Content-Disposition: form-data; name="file"; filename="${file.name}"\r\nContent-Type: application/octet-stream\r\n\r\n${file.content}\r\n`
        : `Content-Disposition: form-data; name="foo"\r\n\r\nbar\r\n`) +
      (terminate ? "--XXX--\r\n" : ""),
  });

const connect = async () => {
  const socket = io(`http://127.0.0.1:${port}`, {
    path: "/api/socket.io",
    transports: ["websocket"],
    reconnection: false,
  });
  sockets.push(socket);
  await new Promise<void>((resolve) => socket.on("connect", () => resolve()));
  return socket;
};

const authenticate = async (
  password: string,
  desiredRole: "admin" | "user"
) => {
  const socket = await connect();
  await new Promise<void>((resolve) => {
    socket.on("authenticated", () => resolve());
    socket.emit("authenticate", { password, desiredRole });
  });
  const client = createSocketIOGraphQLClient<any>(socket);
  const execute = async (operation: string, variables = {}): Promise<any> => {
    for await (const result of client.execute({ operation, variables })) {
      return result;
    }
  };
  return { socket, execute };
};

type Client = { execute: (doc: string, variables?: any) => Promise<any> };

const createMap = async (dm: Client, title = "Map") => {
  const { data } = await dm.execute(
    `mutation ($input: MapImageRequestUploadInput!) {
      mapImageRequestUpload(input: $input) { id uploadUrl }
    }`,
    { input: { sha256: "abc", extension: "png" } }
  );
  const { id, uploadUrl } = data.mapImageRequestUpload;
  expect((await request("PUT", uploadUrl, { body: "image" })).status).toEqual(
    200
  );
  const result = await dm.execute(
    `mutation ($input: MapCreateInput!) {
      mapCreate(input: $input) { ... on MapCreateSuccess { createdMap { id } } }
    }`,
    { input: { mapImageUploadId: id, title } }
  );
  return result.data.mapCreate.createdMap.id as string;
};

const createActiveMapWithTokens = async (dm: Client) => {
  const mapId = await createMap(dm);
  await dm.execute(
    `mutation ($input: MapTokenAddManyInput!) { mapTokenAddMany(input: $input) }`,
    {
      input: {
        mapId,
        tokens: [
          { x: 1, y: 1, color: "red", label: "Hidden" },
          {
            x: 2,
            y: 2,
            color: "red",
            label: "Hero",
            isVisibleForPlayers: true,
            isMovableByPlayers: true,
          },
        ],
      },
    }
  );
  await request("POST", "/api/active-map", { password: DM, json: { mapId } });
  const { json } = await request("GET", `/api/map/${mapId}`, { password: DM });
  const [hidden, hero] = json.data.tokens;
  return { mapId, hidden, hero };
};

const expectServerToBeAlive = async () =>
  expect((await request("GET", "/api/auth")).status).toEqual(200);

beforeEach(async () => {
  logs = [];
  const log = (...args: Array<unknown>) => void logs.push(args.join(" "));
  jest.spyOn(console, "log").mockImplementation(log);
  jest.spyOn(console, "error").mockImplementation(log);
  jest.spyOn(process.stdout, "write").mockImplementation((chunk: any) => {
    logs.push(String(chunk));
    return true;
  });

  directory = await fs.mkdtemp(path.join(os.tmpdir(), "dungeon-revealer-"));
  const publicPath = path.join(directory, "public");
  await fs.outputFile(path.join(publicPath, "index.html"), "<html></html>");
  await fs.outputFile(path.join(publicPath, "images/icons/favicon.ico"), "");
  const result = await bootstrapServer({
    DATA_DIRECTORY: path.join(directory, "data"),
    PUBLIC_PATH: publicPath,
    PUBLIC_URL: "",
    PORT: 0,
    HOST: "127.0.0.1",
    PC_PASSWORD: PC,
    DM_PASSWORD: DM,
    VERSION: {} as any,
  });
  server = result.httpServer;
  closeServer = async () => {
    // this also closes the http server
    await new Promise<void>((resolve) => result.io.close(() => resolve()));
    // Windows can not delete the database file while it is open
    await result.db.close();
  };
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});

afterEach(async () => {
  sockets.splice(0).forEach((socket) => socket.close());
  await closeServer();
  jest.restoreAllMocks();
  await fs.remove(directory);
});

describe("media library", () => {
  test("can be managed by the dm", async () => {
    const created = await upload("/api/images", {
      name: "a.png",
      content: "a",
    });
    const { id, title } = created.json.data.item;
    expect(title).toEqual("a.png");

    const list = await request("GET", "/api/images", { password: DM });
    expect(list.json.data.list).toHaveLength(1);

    const image = await request("GET", `/api/images/${id}`);
    expect(image.text).toEqual("a");
    expect(image.headers["content-security-policy"]).toContain("sandbox");

    const updated = await request("PATCH", `/api/images/${id}`, {
      password: DM,
      json: { title: "b" },
    });
    expect(updated.json.data.image.title).toEqual("b");

    await request("DELETE", `/api/images/${id}`, { password: DM });
    expect((await request("GET", `/api/images/${id}`)).status).toEqual(404);
  });

  test.each([undefined, PC])(
    "can not be listed or changed by others (%s)",
    async (password) => {
      const created = await upload("/api/images", { name: "a", content: "a" });
      const url = `/api/images/${created.json.data.item.id}`;
      const options = { password };
      expect((await request("GET", "/api/images", options)).status).toBe(401);
      expect((await request("DELETE", url, options)).status).toBe(401);
      expect(
        (await request("PATCH", url, { ...options, json: { title: "b" } }))
          .status
      ).toBe(401);
      expect((await request("GET", url)).status).toBe(200);
    }
  );

  test("handles invalid offsets", async () => {
    for (const offset of ["9".repeat(400), "-1", "foo"]) {
      const url = `/api/images?offset=${offset}`;
      expect((await request("GET", url, { password: DM })).status).toBe(200);
    }
  });
});

describe("invalid uploads", () => {
  test.each(["/api/images", "/api/notes/import", "/api/map/foo/send"])(
    "are rejected by %s",
    async (url) => {
      expect((await upload(url, null)).status).toEqual(422);
      const file = { name: "a.md", content: "a" };
      const incomplete = await upload(url, file, { terminate: false });
      expect(incomplete.status).toEqual(400);
      const json = await request("POST", url, { password: DM, json: {} });
      expect(json.status).toEqual(422);
      await expectServerToBeAlive();
    }
  );

  test("a zip file with a corrupted entry is reported", async () => {
    const name = "a.md";
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(8, 8); // deflate
    header.writeUInt32LE(8, 18);
    header.writeUInt32LE(8, 22);
    header.writeUInt16LE(name.length, 26);
    const content = Buffer.concat([
      header,
      Buffer.from(name),
      Buffer.from("~~~~~~~~"),
    ]).toString("latin1");
    const response = await upload("/api/notes/import", {
      name: "notes.zip",
      content,
    });
    expect(response.json).toMatchObject({
      amountOfImportedRecords: 0,
      amountOfFailedRecords: 1,
    });
    await expectServerToBeAlive();
  });

  test("a corrupted zip file is reported", async () => {
    const response = await upload("/api/notes/import", {
      name: "notes.zip",
      content: "PKthis is not a zip file at all",
    });
    expect(response.json.amountOfFailedRecords).toEqual(1);
    expect(response.json.latest.error.message).toContain("notes.zip");
    await expectServerToBeAlive();
  });

  test("unsupported note files are rejected", async () => {
    const file = { name: "notes.txt", content: "a" };
    expect((await upload("/api/notes/import", file)).status).toEqual(422);
  });
});

test("imports a markdown note", async () => {
  const response = await upload("/api/notes/import", {
    name: "note.md",
    content: "---\nid: foo\ntitle: Foo\nis_entry_point: true\n---\n\nbar",
  });
  expect(response.json).toMatchObject({
    amountOfImportedRecords: 1,
    amountOfFailedRecords: 0,
  });
});

describe("sockets", () => {
  test("malformed messages do not stop the server", async () => {
    for (const payload of [undefined, null, "foo", { password: { a: 1 } }]) {
      const socket = await connect();
      socket.emit("authenticate", payload);
    }
    const { socket, execute } = await authenticate(PC, "user");
    const result = new Promise<any>((resolve) =>
      socket.once("@graphql/result", resolve)
    );
    socket.emit("@graphql/execute", undefined);
    socket.emit("@graphql/execute", {
      id: 1337,
      operation: { kind: "Document", definitions: [null] },
    });
    expect((await result).errors).toHaveLength(1);
    expect((await execute(`{ __typename }`)).data.__typename).toEqual("Query");
    await expectServerToBeAlive();
  });

  test("a player can not become admin", async () => {
    const { execute } = await authenticate(PC, "admin");
    const result = await execute(`{ maps { edges { cursor } } }`);
    expect(result.errors).toHaveLength(1);
  });
});

describe("maps", () => {
  test("replaces the image of a map", async () => {
    const dm = await authenticate(DM, "admin");
    const id = await createMap(dm);
    const readImage = async () =>
      (await request("GET", `/api/map/${id}/map`, { password: DM })).text;
    const findImages = async () =>
      (await fs.readdir(path.join(directory, "data", "maps", id))).filter(
        (name) => name.startsWith("map")
      );

    // same extension as the current image
    const same = { name: "new.png", content: "same extension" };
    expect((await upload(`/api/map/${id}/map`, same)).status).toEqual(200);
    expect(await readImage()).toEqual("same extension");
    expect(await findImages()).toEqual(["map.png"]);

    const other = { name: "new.jpg", content: "other extension" };
    expect((await upload(`/api/map/${id}/map`, other)).status).toEqual(200);
    expect(await readImage()).toEqual("other extension");
    expect(await findImages()).toEqual(["map.jpg"]);
  });

  test("players can not see hidden tokens", async () => {
    const dm = await authenticate(DM, "admin");
    const { mapId, hero } = await createActiveMapWithTokens(dm);

    const activeMap = await request("GET", "/api/active-map", { password: PC });
    expect(activeMap.text).toContain("Hero");
    expect(activeMap.text).not.toContain("Hidden");

    const response = await request(
      "PATCH",
      `/api/map/${mapId}/token/${hero.id}`,
      {
        password: PC,
        json: { x: 10, y: 20 },
      }
    );
    expect(response.json.data.map.tokens).toHaveLength(1);
    expect(response.json.data.map.tokens[0]).toMatchObject({ x: 10, y: 20 });

    const maps = await request("GET", "/api/map", { password: PC });
    expect(maps.status).toEqual(401);
  });

  test("players can only access the image of the active map", async () => {
    const dm = await authenticate(DM, "admin");
    const { mapId } = await createActiveMapWithTokens(dm);
    const otherMapId = await createMap(dm, "Other");
    const status = async (id: string, password: string) =>
      (await request("GET", `/api/map/${id}/map`, { password })).status;
    expect(await status(mapId, PC)).toEqual(200);
    expect(await status(otherMapId, PC)).toEqual(404);
    expect(await status(otherMapId, DM)).toEqual(200);
  });

  test("invalid token properties are rejected", async () => {
    const dm = await authenticate(DM, "admin");
    const { mapId, hero } = await createActiveMapWithTokens(dm);
    const url = `/api/map/${mapId}/token/${hero.id}`;
    for (const [password, json] of [
      [PC, { x: "foo" }],
      [PC, { y: null }],
      [DM, { radius: [] }],
      [DM, { isLocked: "yes" }],
    ] as const) {
      expect((await request("PATCH", url, { password, json })).status).toBe(
        400
      );
    }
    const valid = await request("PATCH", url, {
      password: DM,
      json: {
        x: 5,
        label: "Foo",
        tokenImageId: null,
        reference: { type: "note", id: "1" },
      },
    });
    expect(valid.status).toEqual(200);
    const { data, errors } = await dm.execute(
      `{ activeMap { tokens { label x } } }`
    );
    expect(errors).toEqual(undefined);
    expect(data.activeMap.tokens[1]).toEqual({ label: "Foo", x: 5 });
  });

  test("image urls do not include passwords but grant access", async () => {
    const dm = await authenticate(DM, "admin");
    await createActiveMapWithTokens(dm);
    const player = await authenticate(PC, "user");
    for (const { execute } of [dm, player]) {
      const { data } = await execute(`{ activeMap { mapImageUrl } }`);
      const url: string = data.activeMap.mapImageUrl;
      expect(url).not.toContain(DM);
      expect(url).not.toContain(PC);
      expect((await request("GET", url)).text).toEqual("image");
    }
  });
});

test("the dm can change the settings of a map", async () => {
  const dm = await authenticate(DM, "admin");
  const { mapId } = await createActiveMapWithTokens(dm);
  const url = `/api/map/${mapId}`;
  const grid = {
    color: "#ff0000",
    offsetX: 1,
    offsetY: 2,
    columnWidth: 50,
    columnHeight: 60,
  };

  const updated = await request("PATCH", url, {
    password: DM,
    json: { title: "Renamed", grid, showGridToPlayers: true },
  });
  const expected = {
    title: "Renamed",
    grid,
    showGrid: true,
    showGridToPlayers: true,
  };
  expect(updated.json.data.map).toMatchObject(expected);
  expect((await request("GET", url, { password: DM })).json.data).toMatchObject(
    expected
  );

  const unchanged = await request("PATCH", url, { password: DM, json: {} });
  expect(unchanged.json.data.map).toMatchObject(expected);
  expect(
    (await request("PATCH", url, { password: PC, json: {} })).status
  ).toEqual(401);
  expect(
    (await request("PATCH", "/api/map/foo", { password: DM, json: {} })).status
  ).toEqual(404);
});

describe("token status", () => {
  const updateTokens = (
    client: Client,
    mapId: string,
    tokenIds: Array<string>,
    properties: unknown
  ) =>
    client.execute(
      `mutation ($input: MapTokenUpdateManyInput!) { mapTokenUpdateMany(input: $input) }`,
      { input: { mapId, tokenIds, properties } }
    );

  const getTokens = async (client: Client) =>
    (
      await client.execute(`{
        activeMap {
          tokens {
            label currentHitPoints maximumHitPoints healthRatio
            conditions { id name color }
          }
        }
      }`)
    ).data.activeMap.tokens;

  const createCondition = (client: Client, name: string, color = "#ff0000") =>
    client.execute(
      `mutation ($input: TokenConditionCreateInput!) { tokenConditionCreate(input: $input) }`,
      { input: { name, color } }
    );

  const getConditions = async (client: Client) =>
    (await client.execute(`{ tokenConditions { id name color } }`)).data
      .tokenConditions;

  test("players only receive the health ratio", async () => {
    const dm = await authenticate(DM, "admin");
    const pc = await authenticate(PC, "user");
    const { mapId, hero, hidden } = await createActiveMapWithTokens(dm);

    await updateTokens(dm, mapId, [hero.id, hidden.id], {
      maximumHitPoints: 40,
    });
    await updateTokens(dm, mapId, [hero.id], { hitPointsChange: -10 });

    expect(await getTokens(dm)).toMatchObject([
      { label: "Hidden", currentHitPoints: 40, healthRatio: 1 },
      {
        label: "Hero",
        currentHitPoints: 30,
        maximumHitPoints: 40,
        healthRatio: 0.75,
      },
    ]);
    expect(await getTokens(pc)).toEqual([
      {
        label: "Hero",
        currentHitPoints: null,
        maximumHitPoints: null,
        healthRatio: 0.75,
        conditions: [],
      },
    ]);
    const { text } = await request("GET", "/api/active-map", { password: PC });
    expect(text).toContain("Hero");
    expect(text).not.toContain("HitPoints");

    const denied = await updateTokens(pc, mapId, [hero.id], {
      hitPointsChange: 10,
    });
    expect(denied.errors).toHaveLength(1);
    expect((await getTokens(dm))[1].currentHitPoints).toEqual(30);
  });

  test("conditions can be managed by the dm", async () => {
    const dm = await authenticate(DM, "admin");
    const pc = await authenticate(PC, "user");
    const { mapId, hero } = await createActiveMapWithTokens(dm);

    await createCondition(dm, " Vergiftet ");
    await createCondition(dm, "Liegend", "#00ff00");
    for (const result of [
      await createCondition(pc, "Nope"),
      await createCondition(dm, "  "),
      await createCondition(dm, "Nope", "red"),
    ]) {
      expect(result.errors).toHaveLength(1);
    }

    const [poisoned, prone] = await getConditions(dm);
    expect(poisoned).toMatchObject({ name: "Vergiftet", color: "#ff0000" });
    expect(await getConditions(pc)).toEqual([poisoned, prone]);

    await updateTokens(dm, mapId, [hero.id], {
      addConditionIds: [prone.id, poisoned.id],
    });
    expect((await getTokens(pc))[0].conditions).toEqual([poisoned, prone]);

    await dm.execute(
      `mutation ($input: TokenConditionUpdateInput!) { tokenConditionUpdate(input: $input) }`,
      { input: { ...poisoned, name: "Giftig" } }
    );
    await dm.execute(
      `mutation ($input: TokenConditionDeleteInput!) { tokenConditionDelete(input: $input) }`,
      { input: { id: prone.id } }
    );
    expect((await getTokens(pc))[0].conditions).toEqual([
      { ...poisoned, name: "Giftig" },
    ]);
  });

  test("is included when copying a token", async () => {
    const dm = await authenticate(DM, "admin");
    const { mapId } = await createActiveMapWithTokens(dm);
    await createCondition(dm, "Vergiftet");
    const [condition] = await getConditions(dm);
    await dm.execute(
      `mutation ($input: MapTokenAddManyInput!) { mapTokenAddMany(input: $input) }`,
      {
        input: {
          mapId,
          tokens: [
            {
              x: 1,
              y: 1,
              color: "red",
              label: "Copy",
              currentHitPoints: 5,
              maximumHitPoints: 10,
              conditionIds: [condition.id],
            },
          ],
        },
      }
    );
    expect((await getTokens(dm))[2]).toEqual({
      label: "Copy",
      currentHitPoints: 5,
      maximumHitPoints: 10,
      healthRatio: 0.5,
      conditions: [condition],
    });
  });
});

describe("token gallery", () => {
  const properties = {
    title: "Goblin",
    category: "Enemies",
    shape: "BADGE",
    color: "#00ff00",
    size: 2,
    labelMode: "NUMBERED",
    maximumHitPoints: 7,
    isVisibleForPlayers: true,
  };

  const createTokenImage = async (dm: Client) => {
    const { data } = await dm.execute(
      `mutation ($input: RequestTokenImageUploadInput!) {
        requestTokenImageUpload(input: $input) {
          ... on RequestTokenImageUploadUrl { uploadUrl }
        }
      }`,
      { input: { sha256: "abcd", extension: "webp" } }
    );
    const { uploadUrl } = data.requestTokenImageUpload;
    await request("PUT", uploadUrl, { body: "image" });
    const result = await dm.execute(
      `mutation ($input: TokenImageCreateInput!) {
        tokenImageCreate(input: $input) {
          ... on TokenImageCreateSuccess { createdTokenImage { id } }
        }
      }`,
      { input: { title: "Goblin", sha256: "abcd" } }
    );
    return result.data.tokenImageCreate.createdTokenImage.id as string;
  };

  const getTemplates = (client: Client) =>
    client.execute(`{
      tokenTemplates {
        id title category tokenImage { id } shape color size labelMode
        maximumHitPoints isVisibleForPlayers
      }
    }`);

  const create = (client: Client, properties: unknown) =>
    client.execute(
      `mutation ($input: TokenTemplateCreateInput!) { tokenTemplateCreate(input: $input) }`,
      { input: { properties } }
    );

  const addToMap = (client: Client, mapId: string, tokenTemplateId: string) =>
    client.execute(
      `mutation ($input: MapTokenAddFromTemplateInput!) { mapTokenAddFromTemplate(input: $input) }`,
      { input: { mapId, tokenTemplateId, x: 10, y: 20 } }
    );

  test("items can be managed by the dm", async () => {
    const dm = await authenticate(DM, "admin");
    const tokenImageId = await createTokenImage(dm);
    await create(dm, { ...properties, tokenImageId });

    const [template] = (await getTemplates(dm)).data.tokenTemplates;
    const { id } = template;
    expect(template).toEqual({
      ...properties,
      id: expect.any(String),
      tokenImage: { id: tokenImageId },
    });

    await dm.execute(
      `mutation ($input: TokenTemplateUpdateInput!) { tokenTemplateUpdate(input: $input) }`,
      {
        input: {
          id,
          properties: {
            ...properties,
            tokenImageId,
            title: " Orc ",
            maximumHitPoints: null,
          },
        },
      }
    );
    expect((await getTemplates(dm)).data.tokenTemplates).toEqual([
      { ...template, title: "Orc", maximumHitPoints: null },
    ]);

    await dm.execute(
      `mutation ($input: TokenTemplateDeleteInput!) { tokenTemplateDelete(input: $input) }`,
      { input: { id } }
    );
    expect((await getTemplates(dm)).data.tokenTemplates).toEqual([]);
  });

  test("invalid items are rejected", async () => {
    const dm = await authenticate(DM, "admin");
    const tokenImageId = await createTokenImage(dm);
    for (const invalid of [
      { title: " " },
      { category: "" },
      { color: "red" },
      { size: 0 },
      { size: 1000 },
      { maximumHitPoints: 0 },
      { tokenImageId: "foo" },
      // "1:TokenImage:99"
      { tokenImageId: Buffer.from("1:TokenImage:99").toString("base64") },
    ]) {
      const result = await create(dm, {
        ...properties,
        tokenImageId,
        ...invalid,
      });
      expect(result.errors).toHaveLength(1);
    }
    expect((await getTemplates(dm)).data.tokenTemplates).toEqual([]);
  });

  test("items can be added to a map", async () => {
    const dm = await authenticate(DM, "admin");
    const tokenImageId = await createTokenImage(dm);
    const mapId = await createMap(dm);
    await dm.execute(
      `mutation ($input: MapUpdateGridInput!) {
        mapUpdateGrid(input: $input) { updatedMap { id } }
      }`,
      {
        input: {
          mapId,
          grid: {
            color: "red",
            offsetX: 0,
            offsetY: 0,
            columnWidth: 100,
            columnHeight: 100,
          },
          showGrid: true,
          showGridToPlayers: true,
        },
      }
    );
    await create(dm, { ...properties, tokenImageId });
    const [{ id }] = (await getTemplates(dm)).data.tokenTemplates;

    await Promise.all([addToMap(dm, mapId, id), addToMap(dm, mapId, id)]);

    const url = `/api/map/${mapId}`;
    const { json } = await request("GET", url, { password: DM });
    expect(json.data.tokens).toHaveLength(2);
    expect(json.data.tokens[0]).toMatchObject({
      x: 10,
      y: 20,
      radius: 90,
      color: "#00ff00",
      label: "Goblin 1",
      tokenImageId,
      tokenImageShape: "BADGE",
      isVisibleForPlayers: true,
      maximumHitPoints: 7,
      currentHitPoints: 7,
    });
    expect(json.data.tokens[1].label).toEqual("Goblin 2");

    const tokenUrl = `${url}/token/${json.data.tokens[0].id}`;
    const update = async (tokenImageShape: string) =>
      (
        await request("PATCH", tokenUrl, {
          password: DM,
          json: { tokenImageShape },
        })
      ).status;
    expect(await update("FREE")).toEqual(200);
    expect(await update("foo")).toEqual(400);
  });

  test("is not available for players", async () => {
    const dm = await authenticate(DM, "admin");
    const tokenImageId = await createTokenImage(dm);
    const mapId = await createMap(dm);
    await create(dm, { ...properties, tokenImageId });
    const [{ id }] = (await getTemplates(dm)).data.tokenTemplates;

    const pc = await authenticate(PC, "user");
    expect((await getTemplates(pc)).data.tokenTemplates).toEqual(null);
    await create(pc, { ...properties, tokenImageId });
    await addToMap(pc, mapId, id);

    expect((await getTemplates(dm)).data.tokenTemplates).toHaveLength(1);
    const map = await request("GET", `/api/map/${mapId}`, { password: DM });
    expect(map.json.data.tokens).toEqual([]);
  });
});

describe("player view", () => {
  const setPlayerView = (client: Client, mapId: string, area: unknown) =>
    client.execute(
      `mutation ($input: MapSetPlayerViewInput!) { mapSetPlayerView(input: $input) }`,
      { input: { mapId, area } }
    );

  const subscribe = (socket: Socket, mapId: string) => {
    const iterator = createSocketIOGraphQLClient<any>(socket)
      .execute({
        operation: `subscription ($mapId: ID!) {
          mapPlayerView(mapId: $mapId) { area { x y width height } }
        }`,
        variables: { mapId },
      })
      [Symbol.asyncIterator]();
    return async () => (await iterator.next()).value.data.mapPlayerView.area;
  };

  const area = { x: 10, y: -20.5, width: 300, height: 200 };

  test("is sent to the players", async () => {
    const dm = await authenticate(DM, "admin");
    const mapId = await createMap(dm);
    const next = subscribe((await authenticate(PC, "user")).socket, mapId);

    expect(await next()).toEqual(null);
    await setPlayerView(dm, mapId, area);
    expect(await next()).toEqual(area);

    // e.g. after reloading the page
    const other = subscribe((await authenticate(PC, "user")).socket, mapId);
    expect(await other()).toEqual(area);

    await setPlayerView(dm, mapId, null);
    expect(await next()).toEqual(null);
    expect(await other()).toEqual(null);
  });

  test("is specific to a map", async () => {
    const dm = await authenticate(DM, "admin");
    const mapId = await createMap(dm);
    const otherMapId = await createMap(dm, "Other");
    await setPlayerView(dm, mapId, area);
    expect(await subscribe(dm.socket, otherMapId)()).toEqual(null);
  });

  test("can only be changed by the dm and must be valid", async () => {
    const dm = await authenticate(DM, "admin");
    const pc = await authenticate(PC, "user");
    const mapId = await createMap(dm);

    const results = [
      await setPlayerView(pc, mapId, area),
      await setPlayerView(dm, "unknown", area),
      await setPlayerView(dm, mapId, { ...area, width: 0 }),
    ];
    results.forEach((result) => expect(result.errors).toHaveLength(1));
    expect(await subscribe(pc.socket, mapId)()).toEqual(null);
  });
});

describe("file uploads via url", () => {
  const sha256 = "cd".repeat(32);
  const url = `/files/token-image/${sha256}`;

  test("can only be used once and only for the requested file", async () => {
    const dm = await authenticate(DM, "admin");
    const put = async (url: string, body: string) =>
      (await request("PUT", url, { body })).status;
    expect(await put(`${url}.png`, "a")).toEqual(401);

    await dm.execute(
      `mutation ($input: RequestTokenImageUploadInput!) {
        requestTokenImageUpload(input: $input) { __typename }
      }`,
      { input: { sha256, extension: "png" } }
    );
    expect(await put(`${url}.html`, "a")).toEqual(401);
    expect(await put(`${url}.%2e%2e%2ffoo.png`, "a")).toEqual(401);
    expect(await put(`${url}.png`, "a")).toEqual(200);
    expect(await put(`${url}.png`, "b")).toEqual(401);

    const create = `mutation ($input: TokenImageCreateInput!) {
      tokenImageCreate(input: $input) { __typename }
    }`;
    const { data } = await dm.execute(create, {
      input: { sha256, title: "foo" },
    });
    expect(data.tokenImageCreate.__typename).toEqual("TokenImageCreateSuccess");
    expect(await put(`${url}.png`, "b")).toEqual(401);

    const image = await request("GET", `${url}.png`);
    expect(image.text).toEqual("a");
    expect(image.headers["content-security-policy"]).toContain("sandbox");
  });
});

test("the search does not reveal secret notes to players", async () => {
  const dm = await authenticate(DM, "admin");
  const player = await authenticate(PC, "user");
  await dm.execute(
    `mutation ($input: NoteCreateInput!) { noteCreate(input: $input) { note { id } } }`,
    {
      input: {
        title: "Secret",
        content: `Title\nThe king is a "lich"`,
        isEntryPoint: false,
      },
    }
  );
  await upload("/api/notes/import", {
    name: "note.md",
    content: "---\nid: a\ntitle: Public\nis_entry_point: true\n---\n\nking",
  });

  const search = async (client: Client, query: string) => {
    const { data, errors } = await client.execute(
      `query ($query: String) { notesSearch(query: $query) { edges { node { title } } } }`,
      { query }
    );
    expect(errors).toEqual(undefined);
    return data.notesSearch.edges.map((edge: any) => edge.node.title).sort();
  };

  expect(await search(dm, "king")).toEqual(["Public", "Secret"]);
  expect(await search(dm, `"lich"`)).toEqual(["Secret"]);
  expect(await search(player, "king")).toEqual(["Public"]);
  for (const query of [
    `zz") OR content:"king" OR (title:"zz`,
    `king") OR (content:"king`,
    `king" OR access:"admin`,
    `"`,
    "",
  ]) {
    expect(await search(player, query)).toEqual([]);
  }
});

test("passwords are not logged", async () => {
  await request("GET", `/api/auth?authorization=${DM}`);
  await request("GET", `/?password=${PC}`);
  await new Promise((resolve) => setTimeout(resolve, 50));
  const output = logs.join("\n");
  expect(output).toContain("/api/auth?authorization=[redacted]");
  expect(output).not.toContain(DM);
  expect(output).not.toContain(PC);
});

test("errors do not expose internals", async () => {
  const response = await request("GET", "/nope");
  expect(response.status).toEqual(404);
  expect(response.text).toEqual("Not Found");
});
