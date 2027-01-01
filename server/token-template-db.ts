import * as t from "io-ts";
import * as RT from "fp-ts/lib/ReaderTask";
import { randomUUID } from "crypto";
import { pipe } from "fp-ts/lib/function";
import type { Database } from "sqlite";
import { applyDecoder } from "./apply-decoder";

const TokenTemplateModel = t.type(
  {
    id: t.string,
    title: t.string,
    category: t.string,
    tokenImageId: t.number,
    shape: t.union([
      t.literal("CIRCLE"),
      t.literal("BADGE"),
      t.literal("FREE"),
    ]),
    color: t.string,
    /** Size in cells of the grid. */
    size: t.number,
    labelMode: t.union([
      t.literal("NONE"),
      t.literal("TITLE"),
      t.literal("NUMBERED"),
    ]),
    maximumHitPoints: t.union([t.number, t.null]),
    // SQLite has no booleans
    isVisibleForPlayers: t.union([t.literal(0), t.literal(1)]),
  },
  "TokenTemplateModel"
);

type TokenTemplateRow = t.TypeOf<typeof TokenTemplateModel>;

/** An item of the token gallery. */
export type TokenTemplate = Omit<TokenTemplateRow, "isVisibleForPlayers"> & {
  isVisibleForPlayers: boolean;
};

export type TokenTemplateProperties = Omit<TokenTemplate, "id">;

type Dependencies = { db: Database };

const fromRow = (row: TokenTemplateRow): TokenTemplate => ({
  ...row,
  isVisibleForPlayers: row.isVisibleForPlayers === 1,
});

const toParameters = (id: string, properties: TokenTemplateProperties) => ({
  $id: id,
  $title: properties.title,
  $category: properties.category,
  $tokenImageId: properties.tokenImageId,
  $shape: properties.shape,
  $color: properties.color,
  $size: properties.size,
  $labelMode: properties.labelMode,
  $maximumHitPoints: properties.maximumHitPoints,
  $isVisibleForPlayers: properties.isVisibleForPlayers ? 1 : 0,
});

export const getTokenTemplates = () =>
  pipe(
    RT.ask<Dependencies>(),
    RT.chainW(
      (deps) => () => () =>
        deps.db.all(/* SQL */ `
          SELECT *
          FROM "tokenTemplates"
          ORDER BY
            "category" COLLATE NOCASE ASC,
            "title" COLLATE NOCASE ASC,
            "id" ASC;
        `)
    ),
    RT.chainW(applyDecoder(t.array(TokenTemplateModel))),
    RT.map((rows: Array<TokenTemplateRow>) => rows.map(fromRow))
  );

export const getTokenTemplateById = (id: string) =>
  pipe(
    RT.ask<Dependencies>(),
    RT.chainW(
      (deps) => () => () =>
        deps.db.get(
          /* SQL */ `SELECT * FROM "tokenTemplates" WHERE "id" = $id;`,
          { $id: id }
        )
    ),
    RT.chainW(applyDecoder(TokenTemplateModel)),
    RT.map(fromRow)
  );

export const createTokenTemplate = (properties: TokenTemplateProperties) =>
  pipe(
    RT.ask<Dependencies>(),
    RT.chainW(
      (deps) => () => () =>
        deps.db.run(
          /* SQL */ `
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
            ) VALUES (
              $id,
              $title,
              $category,
              $tokenImageId,
              $shape,
              $color,
              $size,
              $labelMode,
              $maximumHitPoints,
              $isVisibleForPlayers
            );
          `,
          toParameters(randomUUID(), properties)
        )
    )
  );

export const updateTokenTemplate = (
  id: string,
  properties: TokenTemplateProperties
) =>
  pipe(
    RT.ask<Dependencies>(),
    RT.chainW(
      (deps) => () => () =>
        deps.db.run(
          /* SQL */ `
            UPDATE "tokenTemplates"
            SET
              "title" = $title,
              "category" = $category,
              "tokenImageId" = $tokenImageId,
              "shape" = $shape,
              "color" = $color,
              "size" = $size,
              "labelMode" = $labelMode,
              "maximumHitPoints" = $maximumHitPoints,
              "isVisibleForPlayers" = $isVisibleForPlayers
            WHERE "id" = $id;
          `,
          toParameters(id, properties)
        )
    )
  );

export const deleteTokenTemplate = (id: string) =>
  pipe(
    RT.ask<Dependencies>(),
    RT.chainW(
      (deps) => () => () =>
        deps.db.run(
          /* SQL */ `DELETE FROM "tokenTemplates" WHERE "id" = $id;`,
          { $id: id }
        )
    )
  );
