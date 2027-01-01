import type { TokenImageShape } from "./__generated__/mapView_TokenRendererMapTokenFragment.graphql";

export type { TokenImageShape };

/** The labels of all shapes, in the order in which they can be selected. */
export const tokenImageShapeLabels: Record<
  Exclude<TokenImageShape, "%future added value">,
  string
> = {
  CIRCLE: "Round",
  BADGE: "Round with color",
  FREE: "Whole image",
};
