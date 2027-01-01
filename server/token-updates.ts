import type { MapEntity } from "./maps";
import { isTokenImageShape } from "./token-image-shape";

const isBoolean = (value: unknown) => typeof value === "boolean";
const isString = (value: unknown) => typeof value === "string";
const isFiniteNumber = (value: unknown) => Number.isFinite(value);

const validators: Record<string, (value: any) => boolean> = {
  x: isFiniteNumber,
  y: isFiniteNumber,
  radius: isFiniteNumber,
  rotation: isFiniteNumber,
  type: isString,
  label: isString,
  color: isString,
  title: isString,
  description: isString,
  isVisibleForPlayers: isBoolean,
  isLocked: isBoolean,
  isMovableByPlayers: isBoolean,
  tokenImageId: (value) => value === null || isString(value),
  tokenImageShape: isTokenImageShape,
  reference: (value) =>
    value === null ||
    (typeof value === "object" && isString(value.type) && isString(value.id)),
};

/**
 * Returns the names of all properties with an invalid value.
 * A single invalid value would make the map unusable for everyone, as it can no longer be serialized.
 */
export const getInvalidTokenProperties = (updates: Record<string, unknown>) =>
  Object.entries(updates)
    .filter(
      ([name, value]) => value !== undefined && !validators[name]?.(value)
    )
    .map(([name]) => name);

/**
 * Remove everything from the map that must not be visible to players.
 */
export const toPlayerMap = (map: MapEntity) => ({
  ...map,
  tokens: map.tokens
    .filter((token) => token.isVisibleForPlayers)
    // players must only know the health ratio, which is available via GraphQL
    .map(({ currentHitPoints, maximumHitPoints, ...token }) => token),
});
