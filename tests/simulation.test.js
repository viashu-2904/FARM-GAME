import assert from "node:assert/strict";
import test from "node:test";
import { renderGame } from "../src/rendering/canvas-renderer.js";
import { applyPlayerAction, advanceSimulation } from "../src/simulation/rules.js";
import { createInitialGameState, GAME_PHASE, transitionGameState } from "../src/state/game-state.js";

function startLevel() {
  return transitionGameState(createInitialGameState(), { type: "START" });
}

function runFixedSteps(state, durationMs) {
  for (let elapsed = 0; elapsed < durationMs; elapsed += 50) {
    state = advanceSimulation(state, 50);
  }
  return state;
}

test("fixed simulation steps advance timer, crop growth, and hazards deterministically", () => {
  let state = startLevel();
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-0-0" });
  state = applyPlayerAction(state, { type: "IRRIGATE", tileId: "tile-0-0" });
  state = runFixedSteps(state, 10000);

  assert.equal(state.timer.elapsedMs, 10000);
  assert.equal(state.timer.remainingMs, state.level.durationMs - 10000);
  assert.equal(state.hazards.count, 1);
  assert.equal(state.hazards.elapsedMs, 0);
  assert.equal(state.tiles[0].crop.growthMs, state.tiles[0].crop.requiredGrowthMs);
  assert.ok(Math.abs(state.water.available - 16) < 1e-8);
});

test("pausing freezes timer and crop growth; timeout produces a terminal outcome", () => {
  let state = startLevel();
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-0-0" });
  state = applyPlayerAction(state, { type: "IRRIGATE", tileId: "tile-0-0" });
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
