import { pipe } from "fp-ts/lib/function";
import * as RT from "fp-ts/lib/ReaderTask";
import * as auth from "./auth";
import * as db from "./token-template-db";
import { getTokenById as getTokenImageById } from "./token-image-db";
import { invalidateResourcesRT } from "./live-query-store";
import type { MapTokenEntity, Maps } from "./maps";

export type TokenTemplate = db.TokenTemplate;
export type TokenTemplateProperties = db.TokenTemplateProperties;

const MAXIMUM_TITLE_LENGTH = 60;
const MAXIMUM_CATEGORY_LENGTH = 40;
const MINIMUM_SIZE = 0.25;
const MAXIMUM_SIZE = 20;
const MAXIMUM_HIT_POINTS = 1000000;

/** Used for maps without a grid. Same value as for the size buttons of a token. */
const DEFAULT_COLUMN_WIDTH = 150;

const parseText = (name: string, value: string, maximumLength: number) => {
  const text = value.trim();
  if (text.length === 0 || text.length > maximumLength) {
    throw new Error(
      `The ${name} must have between 1 and ${maximumLength} characters.`
    );
  }
  return text;
};

const parseProperties = (
  properties: TokenTemplateProperties
): TokenTemplateProperties => {
  if (!/^#[0-9a-f]{6}$/i.test(properties.color)) {
    throw new Error("The color must be a hexadecimal color, e.g. '#ff0000'.");
  }
  if (!(properties.size >= MINIMUM_SIZE && properties.size <= MAXIMUM_SIZE)) {
    throw new Error(
      `The size must be between ${MINIMUM_SIZE} and ${MAXIMUM_SIZE}.`
    );
  }
  const { maximumHitPoints } = properties;
  if (
    maximumHitPoints !== null &&
    !(maximumHitPoints >= 1 && maximumHitPoints <= MAXIMUM_HIT_POINTS)
  ) {
    throw new Error(
      `The hit points must be between 1 and ${MAXIMUM_HIT_POINTS}.`
    );
  }
  return {
    ...properties,
    title: parseText("title", properties.title, MAXIMUM_TITLE_LENGTH),
    category: parseText(
      "category",
      properties.category,
      MAXIMUM_CATEGORY_LENGTH
    ),
  };
};

/** The errors are reported as a rejected promise. */
const validate = (properties: TokenTemplateProperties) =>
  pipe(
    // rejects if the image does not exist
    getTokenImageById(properties.tokenImageId),
    RT.chainW(
      (): RT.ReaderTask<unknown, TokenTemplateProperties> => () => async () =>
        parseProperties(properties)
    )
  );

export const getTokenTemplates = () =>
  pipe(
    auth.requireAdmin(),
    RT.chainW(() => db.getTokenTemplates())
  );

export const getTokenTemplateById = (id: string) =>
  pipe(
    auth.requireAdmin(),
    RT.chainW(() => db.getTokenTemplateById(id))
  );

const invalidateTokenTemplates = () =>
  pipe(
    invalidateResourcesRT(["Query.tokenTemplates"]),
    RT.map(() => null)
  );

export const createTokenTemplate = (properties: TokenTemplateProperties) =>
  pipe(
    auth.requireAdmin(),
    RT.chainW(() => validate(properties)),
    RT.chainW((properties) => db.createTokenTemplate(properties)),
    RT.chainW(() => invalidateTokenTemplates())
  );

export const updateTokenTemplate = (
  id: string,
  properties: TokenTemplateProperties
) =>
  pipe(
    auth.requireAdmin(),
    RT.chainW(() => validate(properties)),
    RT.chainW((properties) => db.updateTokenTemplate(id, properties)),
    RT.chainW(() => invalidateTokenTemplates())
  );

/** Token that were already added to a map are not affected. */
export const deleteTokenTemplate = (id: string) =>
  pipe(
    auth.requireAdmin(),
    RT.chainW(() => db.deleteTokenTemplate(id)),
    RT.chainW(() => invalidateTokenTemplates())
  );

export const createLabel = (
  template: Pick<TokenTemplate, "title" | "labelMode">,
  tokens: ReadonlyArray<Pick<MapTokenEntity, "label">>
) => {
  switch (template.labelMode) {
    case "NONE":
      return "";
    case "TITLE":
      return template.title;
    case "NUMBERED": {
      const prefix = `${template.title} `;
      const numbers = tokens
        .filter((token) => token.label?.startsWith(prefix))
        .map((token) => token.label.slice(prefix.length))
        .filter((suffix) => /^\d{1,6}$/.test(suffix))
        .map(Number);
      return `${prefix}${Math.max(0, ...numbers) + 1}`;
    }
  }
};

export const addMapTokenFromTemplate = (params: {
  mapId: string;
  x: number;
  y: number;
  template: TokenTemplate;
  /** The global id of the image, as it is stored on a token. */
  tokenImageId: string;
}) =>
  pipe(
    auth.requireAdmin(),
    RT.chainW(() => RT.ask<{ maps: Maps }>()),
    RT.chainW((deps) => () => () => {
      const { template } = params;
      return deps.maps.addTokens(params.mapId, (map) => {
        const columnWidth = map.grid?.columnWidth ?? DEFAULT_COLUMN_WIDTH;
        return [
          {
            x: params.x,
            y: params.y,
            // leave a small gap to the lines of the grid
            radius: (columnWidth / 2) * template.size * 0.9,
            color: template.color,
            label: createLabel(template, map.tokens),
            isVisibleForPlayers: template.isVisibleForPlayers,
            tokenImageId: params.tokenImageId,
            tokenImageShape: template.shape,
            maximumHitPoints: template.maximumHitPoints,
          },
        ];
      });
    }),
    RT.chainW(() => invalidateResourcesRT([`Map:${params.mapId}`])),
    RT.map(() => null)
  );
