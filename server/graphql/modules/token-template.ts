import { pipe } from "fp-ts/lib/function";
import * as E from "fp-ts/lib/Either";
import * as RT from "fp-ts/lib/ReaderTask";
import * as lib from "../../token-template-lib";
import { getTokenImageById } from "../../token-image-lib";
import type { TokenImageShape } from "../../token-image-shape";
import { t } from "../type-factory";
import {
  decodeImageId,
  encodeImageId,
  GraphQLTokenImageShapeEnum,
  GraphQLTokenImageType,
} from "./token-image";

const GraphQLTokenTemplateLabelModeEnum = t.enumType<
  lib.TokenTemplate["labelMode"]
>({
  name: "TokenTemplateLabelMode",
  description: "The label of a token that is created from a template.",
  values: [
    { name: "NONE", value: "NONE" },
    { name: "TITLE", value: "TITLE" },
    {
      name: "NUMBERED",
      value: "NUMBERED",
      description: "The title followed by a number, e.g. 'Goblin 2'.",
    },
  ],
});

const GraphQLTokenTemplateType = t.objectType<lib.TokenTemplate>({
  name: "TokenTemplate",
  description:
    "An item of the token gallery, which can be added to a map as a token.",
  fields: () => [
    t.field({ name: "id", type: t.NonNull(t.ID) }),
    t.field({ name: "title", type: t.NonNull(t.String) }),
    t.field({ name: "category", type: t.NonNull(t.String) }),
    t.field({
      name: "tokenImage",
      type: t.NonNull(GraphQLTokenImageType),
      resolve: (source, _, context) =>
        RT.run(getTokenImageById(source.tokenImageId), context),
    }),
    t.field({ name: "shape", type: t.NonNull(GraphQLTokenImageShapeEnum) }),
    t.field({
      name: "color",
      description: "A hexadecimal color, e.g. '#ff0000'.",
      type: t.NonNull(t.String),
    }),
    t.field({
      name: "size",
      description: "The size in cells of the grid.",
      type: t.NonNull(t.Float),
    }),
    t.field({
      name: "labelMode",
      type: t.NonNull(GraphQLTokenTemplateLabelModeEnum),
    }),
    t.field({ name: "maximumHitPoints", type: t.Int }),
    t.field({ name: "isVisibleForPlayers", type: t.NonNull(t.Boolean) }),
  ],
});

const GraphQLTokenTemplatePropertiesInputType = t.inputObjectType({
  name: "TokenTemplatePropertiesInput",
  fields: () => ({
    title: { type: t.NonNullInput(t.String) },
    category: { type: t.NonNullInput(t.String) },
    tokenImageId: { type: t.NonNullInput(t.ID) },
    shape: { type: t.NonNullInput(GraphQLTokenImageShapeEnum) },
    color: { type: t.NonNullInput(t.String) },
    size: { type: t.NonNullInput(t.Float) },
    labelMode: { type: t.NonNullInput(GraphQLTokenTemplateLabelModeEnum) },
    maximumHitPoints: { type: t.Int },
    isVisibleForPlayers: { type: t.NonNullInput(t.Boolean) },
  }),
});

const GraphQLTokenTemplateCreateInputType = t.inputObjectType({
  name: "TokenTemplateCreateInput",
  fields: () => ({
    properties: {
      type: t.NonNullInput(GraphQLTokenTemplatePropertiesInputType),
    },
  }),
});

const GraphQLTokenTemplateUpdateInputType = t.inputObjectType({
  name: "TokenTemplateUpdateInput",
  fields: () => ({
    id: { type: t.NonNullInput(t.ID) },
    properties: {
      type: t.NonNullInput(GraphQLTokenTemplatePropertiesInputType),
    },
  }),
});

const GraphQLTokenTemplateDeleteInputType = t.inputObjectType({
  name: "TokenTemplateDeleteInput",
  fields: () => ({
    id: { type: t.NonNullInput(t.ID) },
  }),
});

const GraphQLMapTokenAddFromTemplateInputType = t.inputObjectType({
  name: "MapTokenAddFromTemplateInput",
  fields: () => ({
    mapId: { type: t.NonNullInput(t.ID) },
    tokenTemplateId: { type: t.NonNullInput(t.ID) },
    x: { type: t.NonNullInput(t.Float) },
    y: { type: t.NonNullInput(t.Float) },
  }),
});

const decodeProperties = (input: {
  title: string;
  category: string;
  tokenImageId: string;
  shape: TokenImageShape;
  color: string;
  size: number;
  labelMode: lib.TokenTemplate["labelMode"];
  maximumHitPoints?: number | null;
  isVisibleForPlayers: boolean;
}): RT.ReaderTask<unknown, lib.TokenTemplateProperties> =>
  pipe(
    decodeImageId(input.tokenImageId),
    E.fold(
      (error) => () => () => Promise.reject(error),
      (tokenImageId) =>
        RT.of({
          ...input,
          tokenImageId,
          maximumHitPoints: input.maximumHitPoints ?? null,
        })
    )
  );

export const queryFields = [
  t.field({
    name: "tokenTemplates",
    description: "All items of the token gallery. Only available for the DM.",
    type: t.List(t.NonNull(GraphQLTokenTemplateType)),
    resolve: (_, __, context) => RT.run(lib.getTokenTemplates(), context),
  }),
];

export const mutationFields = [
  t.field({
    name: "tokenTemplateCreate",
    type: t.Boolean,
    args: {
      input: t.arg(t.NonNullInput(GraphQLTokenTemplateCreateInputType)),
    },
    resolve: (_, { input }, context) =>
      RT.run(
        pipe(
          decodeProperties(input.properties),
          RT.chainW((properties) => lib.createTokenTemplate(properties))
        ),
        context
      ),
  }),
  t.field({
    name: "tokenTemplateUpdate",
    type: t.Boolean,
    args: {
      input: t.arg(t.NonNullInput(GraphQLTokenTemplateUpdateInputType)),
    },
    resolve: (_, { input }, context) =>
      RT.run(
        pipe(
          decodeProperties(input.properties),
          RT.chainW((properties) =>
            lib.updateTokenTemplate(input.id, properties)
          )
        ),
        context
      ),
  }),
  t.field({
    name: "tokenTemplateDelete",
    description:
      "Delete an item of the token gallery. Token on the maps are not affected.",
    type: t.Boolean,
    args: {
      input: t.arg(t.NonNullInput(GraphQLTokenTemplateDeleteInputType)),
    },
    resolve: (_, { input }, context) =>
      RT.run(lib.deleteTokenTemplate(input.id), context),
  }),
  t.field({
    name: "mapTokenAddFromTemplate",
    description: "Add an item of the token gallery to a map.",
    type: t.Boolean,
    args: {
      input: t.arg(t.NonNullInput(GraphQLMapTokenAddFromTemplateInputType)),
    },
    resolve: (_, { input }, context) =>
      RT.run(
        pipe(
          lib.getTokenTemplateById(input.tokenTemplateId),
          RT.chainW((template) =>
            lib.addMapTokenFromTemplate({
              mapId: input.mapId,
              x: input.x,
              y: input.y,
              template,
              tokenImageId: encodeImageId(String(template.tokenImageId)),
            })
          )
        ),
        context
      ),
  }),
];
