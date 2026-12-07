import assert from "node:assert/strict";
import test from "node:test";
import { renderGame } from "../src/rendering/canvas-renderer.js";
import { CROP_DEFINITIONS } from "../src/levels/crops.js";
import { applyPlayerAction, advanceSimulation } from "../src/simulation/rules.js";
import { createInitialGameState, GAME_PHASE, transitionGameState } from "../src/state/game-state.js";

function startLevel() {
  return transitionGameState(createInitialGameState(), { type: "START" });
}

function startTimedLevel() {
  let state = startLevel();
  state = { ...state, score: state.level.objective.targetScore };
  state = transitionGameState(state, { type: "WIN" });
  return transitionGameState(state, { type: "ADVANCE" });
}

function runFixedSteps(state, durationMs) {
  for (let elapsed = 0; elapsed < durationMs; elapsed += 50) {
    state = advanceSimulation(state, 50);
  }
  return state;
}

test("fixed simulation steps advance timer, crop growth, and hazards deterministically", () => {
  let state = startTimedLevel();
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-2-1" });
  state = runFixedSteps(state, state.level.difficulty.hazardIntervalMs);

  assert.equal(state.timer.elapsedMs, state.level.difficulty.hazardIntervalMs);
  assert.equal(
    state.timer.remainingMs,
    state.level.timer.durationMs - state.level.difficulty.hazardIntervalMs,
  );
  assert.equal(state.hazards.count, 1);
  assert.equal(state.hazards.elapsedMs, 0);
  const crop = state.tiles.find((tile) => tile.id === "tile-2-1").crop;
  assert.equal(crop.growthMs, CROP_DEFINITIONS[crop.type].growthDurationMs);
  const expectedWater = state.level.startingWater
    - state.level.difficulty.channelWaterPerSecond
      * state.level.difficulty.hazardIntervalMs / 1000
    - state.level.difficulty.hazardWaterLoss
    - CROP_DEFINITIONS[crop.type].waterPerGrowthCycle;
  assert.ok(Math.abs(state.water.available - expectedWater) < 1e-8);
});

test("pausing freezes timer and crop growth; timeout produces a terminal outcome", () => {
  let state = startTimedLevel();
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-2-1" });
  state = runFixedSteps(state, 500);

  const paused = transitionGameState(state, { type: "PAUSE" });
  assert.strictEqual(advanceSimulation(paused, 5000), paused);

  const almostOutOfTime = {
    ...state,
    timer: { ...state.timer, remainingMs: 50 },
  };
  const lost = advanceSimulation(almostOutOfTime, 50);
  assert.equal(lost.phase, GAME_PHASE.LEVEL_LOST);
  assert.equal(lost.outcome.reason, "time");
});

test("the untimed ridge level advances hazards without timing out", () => {
  let state = transitionGameState(createInitialGameState(), { type: "START" });
  for (let levelIndex = 0; levelIndex < 2; levelIndex += 1) {
    state = { ...state, score: state.level.objective.targetScore };
    state = transitionGameState(state, { type: "WIN" });
    state = transitionGameState(state, { type: "ADVANCE" });
  }

  assert.equal(state.level.timer.enabled, false);
  state = advanceSimulation(state, 50000);
  assert.equal(state.phase, GAME_PHASE.PLAYING);
  assert.equal(state.timer.elapsedMs, 50000);
  assert.equal(state.timer.remainingMs, 0);
  assert.ok(state.hazards.count > 0);
  assert.equal(state.outcome, null);
});

test("rendering reads state without mutating it", () => {
  const state = createInitialGameState();
  const freezeRecursively = (value) => {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
      Object.freeze(value);
      Object.values(value).forEach(freezeRecursively);
    }
    return value;
  };
  const context = new Proxy({}, {
    get: () => () => {},
    set: () => true,
  });

  assert.doesNotThrow(() => renderGame(context, freezeRecursively(state), {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    pixelRatio: 1,
    backingWidth: 960,
    backingHeight: 540,
  }));
});
