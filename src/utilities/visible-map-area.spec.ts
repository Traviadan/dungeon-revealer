import { getMapStateForArea, getVisibleMapArea } from "./visible-map-area";

const image = { width: 2000, height: 1000 };
const sizes = {
  image,
  map: { width: 8, height: 4 },
  viewport: { width: 10, height: 5 },
};

describe("getVisibleMapArea", () => {
  it("includes the space around the map", () => {
    const state = { scale: [1, 1, 1], position: [0, 0, 0] } as any;
    expect(getVisibleMapArea(state, sizes)).toEqual({
      x: -250,
      y: -125,
      width: 2500,
      height: 1250,
    });
  });

  it("considers the position and scale", () => {
    // the map is moved to the left and up, so the bottom right part is visible
    const state = { scale: [2, 2, 1], position: [-4, 2, 0] } as any;
    expect(getVisibleMapArea(state, sizes)).toEqual({
      x: 875,
      y: 437.5,
      width: 1250,
      height: 625,
    });
  });
});

describe("getMapStateForArea", () => {
  const area = { x: 1200, y: 100, width: 400, height: 200 };

  it("shows the same area with the same aspect ratio", () => {
    // the size of the scene depends on the screen
    const others = {
      image,
      map: { width: 16, height: 8 },
      viewport: { width: 20, height: 10 },
    };
    const result = getVisibleMapArea(getMapStateForArea(area, others), others);
    expect(result.x).toBeCloseTo(1200);
    expect(result.y).toBeCloseTo(100);
    expect(result.width).toBeCloseTo(400);
    expect(result.height).toBeCloseTo(200);
  });

  it.each([
    ["wider", { width: 20, height: 5 }, { x: 1000, y: 100, width: 800 }],
    ["higher", { width: 10, height: 10 }, { x: 1200, y: 0, width: 400 }],
  ])("shows the whole area on a %s screen", (_, viewport, expected) => {
    const others = { ...sizes, viewport };
    const result = getVisibleMapArea(getMapStateForArea(area, others), others);
    expect(result.x).toBeCloseTo(expected.x);
    expect(result.y).toBeCloseTo(expected.y);
    expect(result.width).toBeCloseTo(expected.width);
  });
});
