import assert from "node:assert/strict";
import test from "node:test";
import { CAMPAIGN_LEVELS } from "../src/levels/campaign.js";
import { createInitialGameState } from "../src/state/game-state.js";
import {
  calculateScoreBreakdown,
  createOutcomeSnapshot,
} from "../src/simulation/scoring.js";

test("untimed scores separate harvest yield, objective bonus, and water efficiency", () => {
  const state = {
    ...createInitialGameState(),
    score: 12,
    water: { available: 30.1, capacity: 40 },
  };

  assert.deepEqual(calculateScoreBreakdown(state, true), {
    harvestYield: 12,
    objectiveBonus: 25,
    waterEfficiencyBonus: 15,
    timeBonus: 0,
    total: 52,
  });
  assert.deepEqual(calculateScoreBreakdown(state, false), {
    harvestYield: 12,
    objectiveBonus: 0,
    waterEfficiencyBonus: 15,
    timeBonus: 0,
    total: 27,
  });
});

test("timed wins award only whole seconds remaining and outcomes snapshot run totals", () => {
  const level = CAMPAIGN_LEVELS[3];
  const state = {
    ...createInitialGameState(),
    level,
    score: 66,
    harvestedCrops: { turnip: 1, bean: 2, melon: 1 },
    water: { available: 1, capacity: 38 },
    timer: { elapsedMs: 15000, remainingMs: 26999 },
  };
  const outcome = createOutcomeSnapshot(state, "won", null);

  assert.deepEqual(outcome.scoreBreakdown, {
    harvestYield: 66,
    objectiveBonus: 25,
    waterEfficiencyBonus: 0,
    timeBonus: 26,
    total: 117,
  });
  assert.equal(outcome.score, 117);
  assert.deepEqual(outcome.harvestedCrops, { turnip: 1, bean: 2, melon: 1 });
  assert.equal(outcome.waterRemaining, 1);
  assert.equal(outcome.waterUsed, 37);
  assert.equal(outcome.timeRemainingMs, 26999);
});
