import * as sqlite from "sqlite";
import * as path from "path";
import * as fs from "fs-extra";
import { createHash, randomUUID } from "crypto";

/** An item of `public/token-starter-pack/tokens.json`. */
type StarterPackToken = {
  file: string;
  title: string;
  category: string;
  shape: string;
  color: string;
  size: number;
  labelMode: string;
};

const readStarterPack = async (starterPackPath: string | null) => {
  if (starterPackPath === null) {
    return [];
  }
  const indexPath = path.join(starterPackPath, "tokens.json");
  if (!(await fs.pathExists(indexPath))) {
    console.log("The token starter pack is missing and will be skipped.");
    return [];
  }
  const tokens: Array<StarterPackToken> = await fs.readJSON(indexPath);
  return Promise.all(
    tokens.map(async (token) => {
      const filePath = path.join(starterPackPath, token.file);
      const sha256 = createHash("sha256").update(await fs.readFile(filePath));
      return { ...token, filePath, sha256: sha256.digest() };
    })
  );
};

const insertTokenTemplateQuery = /* SQL */ `
  INSERT INTO "tokenTemplates" (
    "id",
    "title",
    "category",
    "tokenImageId",
    "shape",
    "color",
    "size",
    "labelMode",
    "maximumHitPoints",
    "isVisibleForPlayers"
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 0);
`;

export const migrate = async ({
  db,
  dataPath,
  starterPackPath,
}: {
  db: sqlite.Database;
  dataPath: string;
  starterPackPath: string | null;
}) => {
  const starterPack = await readStarterPack(starterPackPath);
  const imageDirectory = path.join(dataPath, "files", "token-image");
  for (const token of starterPack) {
    await fs.copy(
      token.filePath,
      path.join(imageDirectory, `${token.sha256.toString("hex")}.svg`)
    );
  }

  const uploadedImages: Array<{ id: number; title: string }> = await db.all(
    /* SQL */ `SELECT "id", "title" FROM "tokenImages";`
  );

  await db.exec(/* SQL */ `
    BEGIN;
    PRAGMA "user_version" = 5;
    CREATE TABLE "tokenTemplates" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "title" TEXT NOT NULL,
      "category" TEXT NOT NULL,
      "tokenImageId" INTEGER NOT NULL,
      "shape" TEXT NOT NULL,
      "color" TEXT NOT NULL,
      "size" REAL NOT NULL,
      "labelMode" TEXT NOT NULL,
      "maximumHitPoints" INTEGER,
      "isVisibleForPlayers" INTEGER NOT NULL
    );
  `);

  try {
    // images that were uploaded before the gallery existed
    for (const image of uploadedImages) {
      await db.run(insertTokenTemplateQuery, [
        randomUUID(),
        image.title.trim().slice(0, 60) || "Token",
        "My Images",
        image.id,
        "CIRCLE",
        "#ff0000",
        1,
        "NONE",
      ]);
    }

    for (const token of starterPack) {
      const { lastID } = await db.run(
        /* SQL */ `
          INSERT INTO "tokenImages" (
            "title",
            "sha256",
            "sourceSha256",
            "extension",
            "createdAt"
          ) VALUES (?, ?, NULL, 'svg', ?);
        `,
        // Uploaded images should be listed before the ones of the starter pack.
        [token.title, token.sha256, 0]
      );
      await db.run(insertTokenTemplateQuery, [
        randomUUID(),
        token.title,
        token.category,
        lastID,
        token.shape,
        token.color,
        token.size,
        token.labelMode,
      ]);
    }
    await db.exec(/* SQL */ `COMMIT;`);
  } catch (err) {
    await db.exec(/* SQL */ `ROLLBACK;`);
    throw err;
  }
};
