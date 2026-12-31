import * as RT from "fp-ts/lib/ReaderTask";
import * as lib from "../../token-condition-lib";
import { t } from "../type-factory";

export const GraphQLTokenConditionType = t.objectType<lib.TokenCondition>({
  name: "TokenCondition",
  description:
    "A condition (e.g. 'Poisoned') that can be assigned to the tokens of all maps.",
  fields: () => [
    t.field({ name: "id", type: t.NonNull(t.ID) }),
    t.field({ name: "name", type: t.NonNull(t.String) }),
    t.field({
      name: "color",
      description: "A hexadecimal color, e.g. '#ff0000'.",
      type: t.NonNull(t.String),
    }),
  ],
});

const GraphQLTokenConditionCreateInputType = t.inputObjectType({
  name: "TokenConditionCreateInput",
  fields: () => ({
    name: { type: t.NonNullInput(t.String) },
    color: { type: t.NonNullInput(t.String) },
  }),
});

const GraphQLTokenConditionUpdateInputType = t.inputObjectType({
  name: "TokenConditionUpdateInput",
  fields: () => ({
    id: { type: t.NonNullInput(t.ID) },
    name: { type: t.NonNullInput(t.String) },
    color: { type: t.NonNullInput(t.String) },
  }),
});

const GraphQLTokenConditionDeleteInputType = t.inputObjectType({
  name: "TokenConditionDeleteInput",
  fields: () => ({
    id: { type: t.NonNullInput(t.ID) },
  }),
});

export const queryFields = [
  t.field({
    name: "tokenConditions",
    description: "All conditions that can be assigned to a token.",
    type: t.NonNull(t.List(t.NonNull(GraphQLTokenConditionType))),
    resolve: (_, __, context) => RT.run(lib.getTokenConditions(), context),
  }),
];

export const mutationFields = [
  t.field({
    name: "tokenConditionCreate",
    type: t.Boolean,
    args: {
      input: t.arg(t.NonNullInput(GraphQLTokenConditionCreateInputType)),
    },
    resolve: (_, { input }, context) =>
      RT.run(lib.createTokenCondition(input), context),
  }),
  t.field({
    name: "tokenConditionUpdate",
    type: t.Boolean,
    args: {
      input: t.arg(t.NonNullInput(GraphQLTokenConditionUpdateInputType)),
    },
    resolve: (_, { input }, context) =>
      RT.run(lib.updateTokenCondition(input), context),
  }),
  t.field({
    name: "tokenConditionDelete",
    description: "Delete a condition and remove it from all tokens.",
    type: t.Boolean,
    args: {
      input: t.arg(t.NonNullInput(GraphQLTokenConditionDeleteInputType)),
    },
    resolve: (_, { input }, context) =>
      RT.run(lib.deleteTokenCondition(input), context),
  }),
];
