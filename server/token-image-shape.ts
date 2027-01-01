/**
 * How the image of a token is shown on the map.
 *
 * - `CIRCLE`: The image is cut to a circle.
 * - `BADGE`: Same as `CIRCLE`, but inside of a disc with the color of the token.
 * - `FREE`: The whole image is shown.
 */
export const tokenImageShapes = ["CIRCLE", "BADGE", "FREE"] as const;

export type TokenImageShape = typeof tokenImageShapes[number];

export const isTokenImageShape = (value: unknown): value is TokenImageShape =>
  tokenImageShapes.includes(value as TokenImageShape);
