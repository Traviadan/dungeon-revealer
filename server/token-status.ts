type TokenStatus = {
  /** `null` if the token has no hit points. */
  maximumHitPoints: number | null;
  currentHitPoints: number | null;
  conditionIds: Array<string>;
};

export type TokenStatusUpdates = {
  /** `null` removes the hit points of the token. */
  maximumHitPoints?: number | null;
  currentHitPoints?: number | null;
  /** Negative for damage and positive for healing. */
  hitPointsChange?: number | null;
  addConditionIds?: Array<string> | null;
  removeConditionIds?: Array<string> | null;
};

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.min(Math.max(value, minimum), maximum);

export const updateTokenStatus = (
  token: TokenStatus,
  updates: TokenStatusUpdates
) => {
  if (updates.maximumHitPoints === null) {
    token.maximumHitPoints = null;
    token.currentHitPoints = null;
  } else if (updates.maximumHitPoints !== undefined) {
    token.maximumHitPoints = Math.max(1, updates.maximumHitPoints);
  }

  if (token.maximumHitPoints !== null) {
    const current =
      updates.currentHitPoints ??
      token.currentHitPoints ??
      token.maximumHitPoints;
    token.currentHitPoints = clamp(
      current + (updates.hitPointsChange ?? 0),
      0,
      token.maximumHitPoints
    );
  }

  const conditionIds = new Set(token.conditionIds);
  updates.addConditionIds?.forEach((id) => conditionIds.add(id));
  updates.removeConditionIds?.forEach((id) => conditionIds.delete(id));
  token.conditionIds = Array.from(conditionIds);
};

/** Value between 0 and 1 or `null` if the token has no hit points. */
export const getHealthRatio = (token: TokenStatus) =>
  token.maximumHitPoints === null || token.currentHitPoints === null
    ? null
    : token.currentHitPoints / token.maximumHitPoints;
