import assert from "node:assert/strict";
import test from "node:test";
import { applyPlayerAction, advanceSimulation } from "../src/simulation/rules.js";
import { createInitialGameState, GAME_PHASE, transitionGameState } from "../src/state/game-state.js";

test("central transitions reject illegal phase changes and advance all campaign levels", () => {
  const menu = createInitialGameState();
  assert.strictEqual(transitionGameState(menu, { type: "PAUSE" }), menu);

  let state = transitionGameState(menu, { type: "START" });
  for (let levelIndex = 0; levelIndex < 4; levelIndex += 1) {
    assert.equal(state.phase, GAME_PHASE.PLAYING);
    state = transitionGameState(state, { type: "WIN" });
    assert.equal(state.phase, GAME_PHASE.LEVEL_WON);
    state = transitionGameState(state, { type: "ADVANCE" });
  }
  assert.equal(state.phase, GAME_PHASE.CAMPAIGN_COMPLETE);
  assert.strictEqual(transitionGameState(state, { type: "ADVANCE" }), state);
});

test("restart clears run state and creates a fresh playing level", () => {
  let state = transitionGameState(createInitialGameState(), { type: "START" });
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-2-1" });
  state = applyPlayerAction(state, { type: "IRRIGATE", tileId: "tile-2-2" });
  state = advanceSimulation(state, 500);

  const restarted = transitionGameState(state, { type: "RESTART" });
  assert.equal(restarted.phase, GAME_PHASE.PLAYING);
  assert.equal(restarted.levelIndex, state.levelIndex);
  assert.equal(restarted.score, 0);
  assert.equal(restarted.timer.elapsedMs, 0);
  assert.equal(restarted.timer.remainingMs, restarted.level.durationMs);
  assert.equal(restarted.water.available, restarted.level.startingWater);
  assert.equal(restarted.seeds.available, restarted.level.startingSeeds);
  assert.equal(restarted.hazards.count, 0);
  assert.deepEqual(restarted.tiles, createInitialGameState().tiles);
  assert.ok(restarted.tiles.every((tile) => tile.crop === null));
});

test("player actions are ignored while paused and after a level outcome", () => {
  const playing = transitionGameState(createInitialGameState(), { type: "START" });
  const paused = transitionGameState(playing, { type: "PAUSE" });
  assert.strictEqual(
    applyPlayerAction(paused, { type: "PLANT", tileId: "tile-2-1" }),
    paused,
  );

  const won = transitionGameState(playing, { type: "WIN" });
  assert.strictEqual(
    applyPlayerAction(won, { type: "PLANT", tileId: "tile-2-1" }),
    won,
  );
});
