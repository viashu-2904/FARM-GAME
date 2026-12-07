export const OBJECTIVE_COMPLETION_BONUS = 25;
export const MAX_WATER_EFFICIENCY_BONUS = 20;

export function calculateScoreBreakdown(state, objectiveCompleted) {
  const waterRemaining = Math.max(
    0,
    Math.min(state.water.available, state.water.capacity),
  );
  const waterEfficiencyBonus = state.water.capacity > 0
    ? Math.floor(
      MAX_WATER_EFFICIENCY_BONUS * waterRemaining / state.water.capacity,
    )
    : 0;
  const objectiveBonus = objectiveCompleted ? OBJECTIVE_COMPLETION_BONUS : 0;
  const timeBonus = objectiveCompleted && state.level.timer.enabled
    ? Math.floor(Math.max(0, state.timer.remainingMs) / 1000)
    : 0;
  const harvestYield = state.score;

  return {
    harvestYield,
    objectiveBonus,
    waterEfficiencyBonus,
    timeBonus,
    total: harvestYield + objectiveBonus + waterEfficiencyBonus + timeBonus,
  };
}

export function createOutcomeSnapshot(state, kind, reason) {
  const won = kind === "won";
  const scoreBreakdown = calculateScoreBreakdown(state, won);
  const waterRemaining = Math.max(0, state.water.available);

  return {
    kind,
    reason,
    score: scoreBreakdown.total,
    scoreBreakdown,
    harvestedCrops: { ...state.harvestedCrops },
    waterRemaining,
    waterUsed: Math.max(0, state.level.startingWater - waterRemaining),
    timeRemainingMs: Math.max(0, state.timer.remainingMs),
  };
}
