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
    state = {
      ...state,
      score: state.level.objective.targetScore,
      harvestedCrops: Object.fromEntries(
        (state.level.objective.requiredCrops || []).map(({ cropId, count }) => [cropId, count]),
      ),
      harvestedTiles: Object.fromEntries(
        (state.level.objective.requiredHarvestTiles || []).map(({ tileId, count }) => [tileId, count]),
      ),
    };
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
  state = {
    ...state,
    geometry: { elapsedMs: 12000, phaseIndex: 1, shiftCount: 3 },
    hazards: { elapsedMs: 9000, count: 2 },
    score: 18,
    harvestedCrops: { turnip: 1 },
    harvestedTiles: { "tile-3-2": 1 },
    feedback: { message: "old action", remainingMs: 500 },
  };

  const restarted = transitionGameState(state, { type: "RESTART" });
  const initial = createInitialGameState();
  assert.equal(restarted.phase, GAME_PHASE.PLAYING);
  assert.equal(restarted.levelIndex, state.levelIndex);
  assert.equal(restarted.score, 0);
  assert.equal(restarted.timer.elapsedMs, 0);
  assert.equal(restarted.timer.remainingMs, restarted.level.timer.durationMs);
  assert.equal(restarted.water.available, restarted.level.startingWater);
  assert.equal(restarted.seeds.available, restarted.level.startingSeeds);
  assert.deepEqual(restarted.harvestedCrops, {});
  assert.deepEqual(restarted.harvestedTiles, {});
  assert.deepEqual(restarted.geometry, initial.geometry);
  assert.deepEqual(restarted.hazards, initial.hazards);
  assert.equal(restarted.feedback, null);
  assert.equal(restarted.outcome, null);
  assert.deepEqual(restarted.tiles, initial.tiles);
  assert.ok(restarted.tiles.every((tile) => tile.crop === null));
});

test("the mixed Level 3 objective requires every crop type as well as its score", () => {
  let state = transitionGameState(createInitialGameState(), { type: "START" });
  for (let levelIndex = 0; levelIndex < 2; levelIndex += 1) {
    state = {
      ...state,
      score: state.level.objective.targetScore,
      harvestedTiles: Object.fromEntries(
        (state.level.objective.requiredHarvestTiles || []).map(({ tileId, count }) => [tileId, count]),
      ),
    };
    state = transitionGameState(state, { type: "WIN" });
    state = transitionGameState(state, { type: "ADVANCE" });
  }

  assert.equal(state.level.id, "waters-edge");
  const scoreOnly = { ...state, score: state.level.objective.targetScore };
  assert.strictEqual(transitionGameState(scoreOnly, { type: "WIN" }), scoreOnly);

  const turnipsOnly = {
    ...scoreOnly,
    harvestedCrops: { turnip: 6 },
  };
  assert.strictEqual(transitionGameState(turnipsOnly, { type: "WIN" }), turnipsOnly);

  const completeMix = {
    ...scoreOnly,
    harvestedCrops: { turnip: 1, bean: 1, melon: 1 },
  };
  assert.equal(transitionGameState(completeMix, { type: "WIN" }).phase, GAME_PHASE.LEVEL_WON);
});

test("Level 2 rejects score-only wins until the lower bed has been harvested", () => {
  let state = transitionGameState(createInitialGameState(), { type: "START" });
  state = {
    ...state,
    score: state.level.objective.targetScore,
  };
  state = transitionGameState(state, { type: "WIN" });
  state = transitionGameState(state, { type: "ADVANCE" });

  const scoreOnly = { ...state, score: state.level.objective.targetScore };
  assert.strictEqual(transitionGameState(scoreOnly, { type: "WIN" }), scoreOnly);

  const completed = {
    ...scoreOnly,
    harvestedTiles: { "tile-3-2": 1 },
  };
  assert.equal(transitionGameState(completed, { type: "WIN" }).phase, GAME_PHASE.LEVEL_WON);
});

test("player actions are ignored while paused and after a level outcome", () => {
  const playing = transitionGameState(createInitialGameState(), { type: "START" });
  const paused = transitionGameState(playing, { type: "PAUSE" });
  assert.strictEqual(
    applyPlayerAction(paused, { type: "PLANT", tileId: "tile-2-1" }),
    paused,
  );

  const won = transitionGameState({
    ...playing,
    score: playing.level.objective.targetScore,
  }, { type: "WIN" });
  assert.strictEqual(
    applyPlayerAction(won, { type: "PLANT", tileId: "tile-2-1" }),
    won,
  );
});

test("locked levels stay blocked; wins unlock replay and preserve each best score", () => {
  const menu = createInitialGameState();
  assert.strictEqual(
    transitionGameState(menu, { type: "SELECT_LEVEL", levelIndex: 1 }),
    menu,
  );
  const forgedWin = { ...menu, phase: GAME_PHASE.LEVEL_WON };
  assert.strictEqual(
    transitionGameState(forgedWin, { type: "ADVANCE" }),
    forgedWin,
  );

  let state = transitionGameState(menu, { type: "START" });
  assert.strictEqual(transitionGameState(state, { type: "WIN" }), state);
  state = {
    ...state,
    score: state.level.objective.targetScore + 5,
  };
  state = transitionGameState(state, { type: "WIN" });
  assert.equal(state.campaignProgress.unlockedLevelIndex, 1);
  assert.equal(state.outcome.scoreBreakdown.harvestYield, 13);
  assert.equal(state.outcome.scoreBreakdown.objectiveBonus, 25);
  assert.equal(state.campaignProgress.bestScores["first-furrow"], 58);
  assert.deepEqual(state.campaignProgress.completedLevels, ["first-furrow"]);
  assert.strictEqual(transitionGameState(state, { type: "WIN" }), state);

  const replay = transitionGameState(state, { type: "SELECT_LEVEL", levelIndex: 0 });
  assert.equal(replay.phase, GAME_PHASE.MENU);
  assert.equal(replay.levelIndex, 0);
  assert.equal(replay.campaignProgress.bestScores["first-furrow"], 58);

  const nextLevel = transitionGameState(replay, { type: "SELECT_LEVEL", levelIndex: 1 });
  assert.equal(nextLevel.levelIndex, 1);
  assert.equal(nextLevel.phase, GAME_PHASE.MENU);

  const locked = transitionGameState(nextLevel, { type: "SELECT_LEVEL", levelIndex: 2 });
  assert.strictEqual(locked, nextLevel);
});

test("losing records the best score without unlocking another level", () => {
  const playing = transitionGameState(createInitialGameState(), { type: "START" });
  const lost = transitionGameState({ ...playing, score: 12 }, {
    type: "LOSE",
    reason: "time",
  });

  assert.equal(lost.phase, GAME_PHASE.LEVEL_LOST);
  assert.equal(lost.campaignProgress.unlockedLevelIndex, 0);
  assert.equal(lost.outcome.scoreBreakdown.harvestYield, 12);
  assert.equal(lost.outcome.scoreBreakdown.objectiveBonus, 0);
  assert.equal(lost.campaignProgress.bestScores["first-furrow"], 32);
  assert.deepEqual(lost.campaignProgress.completedLevels, []);
});

test("returning from results enters the main menu without losing campaign progress", () => {
  let state = transitionGameState(createInitialGameState(), { type: "START" });
  state = {
    ...state,
    score: state.level.objective.targetScore,
  };
  state = transitionGameState(state, { type: "WIN" });
  const menu = transitionGameState(state, { type: "MAIN_MENU" });

  assert.equal(menu.phase, GAME_PHASE.MENU);
  assert.equal(menu.levelIndex, 0);
  assert.equal(menu.score, 0);
  assert.equal(menu.campaignProgress.unlockedLevelIndex, 1);
  assert.deepEqual(menu.campaignProgress.completedLevels, ["first-furrow"]);
});

test("resetting progress is menu-only and restores the locked first-level baseline", () => {
  let state = transitionGameState(createInitialGameState(), { type: "START" });
  assert.strictEqual(
    transitionGameState(state, { type: "RESET_PROGRESS" }),
    state,
  );
  state = {
    ...state,
    score: state.level.objective.targetScore,
  };
  state = transitionGameState(state, { type: "WIN" });
  const menu = transitionGameState(state, { type: "MAIN_MENU" });
  const reset = transitionGameState(menu, { type: "RESET_PROGRESS" });

  assert.equal(reset.phase, GAME_PHASE.MENU);
  assert.equal(reset.levelIndex, 0);
  assert.equal(reset.campaignProgress.unlockedLevelIndex, 0);
  assert.deepEqual(reset.campaignProgress.bestScores, {});
  assert.deepEqual(reset.campaignProgress.completedLevels, []);
  assert.equal(reset.water.available, reset.level.startingWater);
  assert.ok(reset.tiles.every((tile) => tile.crop === null));
});
