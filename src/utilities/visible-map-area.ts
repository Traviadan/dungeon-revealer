type Dimensions = { width: number; height: number };

/** Area of a map in pixels of the map image. */
export type MapArea = Dimensions & { x: number; y: number };

type MapState = {
  scale: [number, number, number];
  position: [number, number, number];
};

type Sizes = {
  /** Size of the map image in pixels. */
  image: Dimensions;
  /** Size of the unscaled map within the scene. */
  map: Dimensions;
  /** Size of the visible part of the scene. */
  viewport: Dimensions;
};

/** The area includes the space around the map if that is visible. */
export const getVisibleMapArea = (
  { scale: [scale], position: [x, y] }: MapState,
  { image, map, viewport }: Sizes
): MapArea => {
  const width = (viewport.width / scale / map.width) * image.width;
  const height = (viewport.height / scale / map.height) * image.height;
  // the center of the map is the origin of the scene and the y axis points upwards
  const centerX = (0.5 - x / scale / map.width) * image.width;
  const centerY = (0.5 + y / scale / map.height) * image.height;
  return { x: centerX - width / 2, y: centerY - height / 2, width, height };
};

/** The whole area is visible, even if the viewport has a different aspect ratio. */
export const getMapStateForArea = (
  area: MapArea,
  { image, map, viewport }: Sizes
): MapState => {
  const width = (area.width / image.width) * map.width;
  const height = (area.height / image.height) * map.height;
  const scale = Math.min(viewport.width / width, viewport.height / height);
  const centerX = (area.x + area.width / 2) / image.width;
  const centerY = (area.y + area.height / 2) / image.height;
  return {
    scale: [scale, scale, 1],
    position: [
      (0.5 - centerX) * map.width * scale,
      (centerY - 0.5) * map.height * scale,
      0,
    ],
  };
};
