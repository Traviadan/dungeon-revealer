import { getHealthRatio, updateTokenStatus } from "./token-status";

const createToken = (
  currentHitPoints: number | null = null,
  maximumHitPoints: number | null = null
) => ({
  currentHitPoints,
  maximumHitPoints,
  conditionIds: ["a"],
});

const update = (
  token: ReturnType<typeof createToken>,
  updates: Parameters<typeof updateTokenStatus>[1]
) => {
  updateTokenStatus(token, updates);
  return [token.currentHitPoints, token.maximumHitPoints];
};

describe("updateTokenStatus", () => {
  it("starts with full hit points", () => {
    expect(update(createToken(), { maximumHitPoints: 20 })).toEqual([20, 20]);
    expect(update(createToken(), { maximumHitPoints: 0 })).toEqual([1, 1]);
  });

  it("applies damage and healing within the limits", () => {
    expect(update(createToken(15, 20), { hitPointsChange: -6 })).toEqual([
      9, 20,
    ]);
    expect(update(createToken(5, 20), { hitPointsChange: -6 })).toEqual([
      0, 20,
    ]);
    expect(update(createToken(15, 20), { hitPointsChange: 6 })).toEqual([
      20, 20,
    ]);
  });

  it("limits the current hit points to the maximum", () => {
    expect(update(createToken(5, 20), { currentHitPoints: 30 })).toEqual([
      20, 20,
    ]);
    expect(update(createToken(15, 20), { maximumHitPoints: 10 })).toEqual([
      10, 10,
    ]);
  });

  it("ignores damage if the token has no hit points", () => {
    expect(update(createToken(), { hitPointsChange: -6 })).toEqual([
      null,
      null,
    ]);
  });

  it("can remove the hit points", () => {
    expect(update(createToken(5, 20), { maximumHitPoints: null })).toEqual([
      null,
      null,
    ]);
  });

  it("adds and removes conditions", () => {
    const token = createToken();
    updateTokenStatus(token, { addConditionIds: ["a", "b"] });
    expect(token.conditionIds).toEqual(["a", "b"]);
    updateTokenStatus(token, { removeConditionIds: ["a", "c"] });
    expect(token.conditionIds).toEqual(["b"]);
  });
});

describe("getHealthRatio", () => {
  it("returns the remaining share of the hit points", () => {
    expect(getHealthRatio(createToken(5, 20))).toEqual(0.25);
    expect(getHealthRatio(createToken())).toEqual(null);
  });
});
