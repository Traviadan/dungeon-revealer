import { randomUUID } from "crypto";
import { pipe } from "fp-ts/lib/function";
import * as RT from "fp-ts/lib/ReaderTask";
import * as auth from "./auth";
import { invalidateResourcesRT } from "./live-query-store";
import type { Settings } from "./settings";

/** A condition (e.g. "Poisoned") that can be assigned to the tokens of all maps. */
export type TokenCondition = {
  id: string;
  name: string;
  /** e.g. "#ff0000" */
  color: string;
};

type SettingsDependency = {
  settings: Settings;
};

const MAXIMUM_NAME_LENGTH = 40;

const parseProperties = (params: { name: string; color: string }) => {
  const name = params.name.trim();
  if (name.length === 0 || name.length > MAXIMUM_NAME_LENGTH) {
    throw new Error(
      `The name must have between 1 and ${MAXIMUM_NAME_LENGTH} characters.`
    );
  }
  if (!/^#[0-9a-f]{6}$/i.test(params.color)) {
    throw new Error("The color must be a hexadecimal color, e.g. '#ff0000'.");
  }
  return { name, color: params.color };
};

export const getTokenConditions = () =>
  pipe(
    auth.requireAuth(),
    RT.chainW(() => RT.ask<SettingsDependency>()),
    RT.map((deps) => deps.settings.get("tokenConditions"))
  );

const updateTokenConditions = (
  update: (conditions: Array<TokenCondition>) => Array<TokenCondition>,
  invalidatedResources: Array<string>
) =>
  pipe(
    auth.requireAdmin(),
    RT.chainW(() => RT.ask<SettingsDependency>()),
    RT.chain((deps) => () => async () => {
      const conditions = deps.settings.get("tokenConditions");
      deps.settings.set("tokenConditions", update(conditions));
    }),
    RT.chainW(() =>
      invalidateResourcesRT(["Query.tokenConditions", ...invalidatedResources])
    ),
    RT.map(() => null)
  );

export const createTokenCondition = (params: { name: string; color: string }) =>
  updateTokenConditions(
    (conditions) => [
      ...conditions,
      { id: randomUUID(), ...parseProperties(params) },
    ],
    []
  );

export const updateTokenCondition = (params: TokenCondition) =>
  updateTokenConditions(
    (conditions) =>
      conditions.map((condition) =>
        condition.id === params.id
          ? { id: condition.id, ...parseProperties(params) }
          : condition
      ),
    [`TokenCondition:${params.id}`]
  );

/** Tokens may still refer to the condition. Those references are ignored. */
export const deleteTokenCondition = (params: { id: string }) =>
  updateTokenConditions(
    (conditions) =>
      conditions.filter((condition) => condition.id !== params.id),
    [`TokenCondition:${params.id}`]
  );
