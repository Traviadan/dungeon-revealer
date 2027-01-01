import os from "os";
import path from "path";
import fs from "fs-extra";
import { initialize } from "./database";
import { createTokenImage, getTokenById } from "./token-image-db";
import { getTokenTemplates } from "./token-template-db";
import { createLabel } from "./token-template-lib";

const starterPackPath = path.join(__dirname, "../public/token-starter-pack");

let dataPath: string;

beforeEach(async () => {
  dataPath = await fs.mkdtemp(path.join(os.tmpdir(), "dungeon-revealer-"));
});

afterEach(async () => {
  await fs.remove(dataPath);
});

describe("starter pack", () => {
  test("is added to the gallery of a new database", async () => {
    const db = await initialize({ dataPath, starterPackPath });
    const index = await fs.readJSON(path.join(starterPackPath, "tokens.json"));
    const templates = await getTokenTemplates()({ db })();
    expect(templates).toHaveLength(index.length);
    expect(templates.find(({ title }) => title === "Goblin")).toMatchObject({
      category: "Enemies",
      shape: "BADGE",
      labelMode: "NUMBERED",
      maximumHitPoints: null,
      isVisibleForPlayers: false,
    });

    for (const { tokenImageId } of templates) {
      const image = await getTokenById(tokenImageId)({ db })();
      const fileName = `${image.sha256.toString("hex")}.${image.extension}`;
      const filePath = path.join(dataPath, "files/token-image", fileName);
      expect(await fs.readFile(filePath, "utf-8")).toContain("<svg");
    }
    await db.close();
  });

  test("is only added once", async () => {
    let db = await initialize({ dataPath, starterPackPath });
    await db.run(`DELETE FROM "tokenTemplates";`);
    await db.close();
    db = await initialize({ dataPath, starterPackPath });
    expect(await getTokenTemplates()({ db })()).toEqual([]);
    await db.close();
  });
});

test("existing images are added to the gallery", async () => {
  let db = await initialize({ dataPath });
  const tokenImageId = await createTokenImage({
    title: "My Hero",
    sha256: "69",
    sourceSha256: null,
    fileExtension: "webp",
  })({ db })();
  // state of the database before the gallery has been added
  await db.exec(`DROP TABLE "tokenTemplates"; PRAGMA "user_version" = 4;`);
  await db.close();

  db = await initialize({ dataPath });
  expect(await getTokenTemplates()({ db })()).toEqual([
    {
      id: expect.any(String),
      title: "My Hero",
      category: "My Images",
      tokenImageId,
      shape: "CIRCLE",
      color: "#ff0000",
      size: 1,
      labelMode: "NONE",
      maximumHitPoints: null,
      isVisibleForPlayers: false,
    },
  ]);
  await db.close();
});

describe("createLabel", () => {
  const tokens = ["Goblin", "Goblin 1", "Goblin 7", "Goblin King", "Orc 9"].map(
    (label) => ({ label })
  );

  test.each([
    ["NONE", "Goblin", ""],
    ["TITLE", "Goblin", "Goblin"],
    ["NUMBERED", "Goblin", "Goblin 8"],
    ["NUMBERED", "Troll", "Troll 1"],
  ] as const)("%s %s", (labelMode, title, label) => {
    expect(createLabel({ labelMode, title }, tokens)).toEqual(label);
  });
});
