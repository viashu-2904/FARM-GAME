import assert from "node:assert/strict";
import test from "node:test";
import { TERRAIN } from "../src/levels/campaign.js";
import { calculateScoreBreakdown } from "../src/simulation/scoring.js";
import {
  applyPlayerAction,
  advanceSimulation,
} from "../src/simulation/rules.js";
import {
  findIrrigationRoute,
  isCropConnectedToWater,
  recomputeIrrigationConnections,
} from "../src/simulation/placement.js";
import {
  createInitialGameState,
  GAME_PHASE,
  isLevelObjectiveComplete,
  transitionGameState,
} from "../src/state/game-state.js";

function startLevelTwo() {
  let state = transitionGameState(createInitialGameState(), { type: "START" });
  state = {
    ...state,
    score: state.level.objective.targetScore,
  };
  state = transitionGameState(state, { type: "WIN" });
  return transitionGameState(state, { type: "ADVANCE" });
}

function advanceFor(state, durationMs) {
  for (let elapsedMs = 0; elapsedMs < durationMs; elapsedMs += 50) {
    state = advanceSimulation(state, 50);
  }
  return state;
}

test("an obstacle isolating the source disconnects channels, crops, and route search", () => {
  const tiles = [
    {
      id: "source",
      row: 0,
      column: 0,
      terrain: TERRAIN.WATER_SOURCE,
      crop: null,
      irrigation: null,
      geometryBlocked: false,
    },
    {
      id: "barrier",
      row: 0,
      column: 1,
      terrain: TERRAIN.OBSTACLE,
      crop: null,
      irrigation: null,
      geometryBlocked: false,
    },
    {
      id: "channel",
      row: 0,
      column: 2,
      terrain: TERRAIN.IRRIGATION_CHANNEL,
      crop: null,
      irrigation: {
        connected: true,
        waterPerSecond: 0.1,
        baseTerrain: TERRAIN.SOIL,
      },
      geometryBlocked: false,
    },
    {
      id: "crop",
      row: 1,
      column: 2,
      terrain: TERRAIN.SOIL,
      crop: {
        type: "turnip",
        growthMs: 0,
        droughtMs: 0,
        status: "planted",
        waterStatus: "waiting",
      },
      irrigation: null,
      geometryBlocked: false,
    },
    {
      id: "target",
      row: 0,
      column: 3,
      terrain: TERRAIN.SOIL,
      crop: null,
      irrigation: null,
      geometryBlocked: false,
    },
  ];
  const disconnectedTiles = recomputeIrrigationConnections(tiles);
  const channel = disconnectedTiles.find((tile) => tile.id === "channel");
  const crop = disconnectedTiles.find((tile) => tile.id === "crop");

  assert.equal(channel.irrigation.connected, false);
  assert.equal(isCropConnectedToWater(crop, disconnectedTiles), false);
  assert.equal(findIrrigationRoute(disconnectedTiles, "target"), null);
});

test("zero water rejects irrigation, and removing a paid route refunds nothing", () => {
  let state = transitionGameState(createInitialGameState(), { type: "START" });
  const zeroWater = {
    ...state,
    water: { ...state.water, available: 0 },
  };
  const rejected = applyPlayerAction(zeroWater, {
    type: "IRRIGATE",
    tileId: "tile-1-1",
  });
  assert.equal(rejected.water.available, 0);
  assert.equal(rejected.tiles.find((tile) => tile.id === "tile-1-1").irrigation, null);
  assert.match(rejected.feedback.message, /Not enough water/);

  state = applyPlayerAction(state, {
    type: "IRRIGATE_ROUTE",
    tileId: "tile-2-4",
  });
  const paidWater = state.water.available;
  assert.ok(paidWater < state.level.startingWater);
  assert.equal(
    state.tiles.find((tile) => tile.id === "tile-1-1").irrigation.connected,
    true,
  );

  const removed = applyPlayerAction(state, {
    type: "REMOVE_IRRIGATION",
    tileId: "tile-1-1",
  });
  assert.equal(removed.water.available, paidWater);
  assert.equal(removed.tiles.find((tile) => tile.id === "tile-1-1").terrain, TERRAIN.SOIL);
  assert.match(removed.feedback.message, /No setup water is refunded/);
});

test("an immature crop cannot be harvested or scored", () => {
  let state = transitionGameState(createInitialGameState(), { type: "START" });
  state = applyPlayerAction(state, {
    type: "PLANT",
    tileId: "tile-2-1",
    cropId: "turnip",
  });
  const cropBefore = state.tiles.find((tile) => tile.id === "tile-2-1").crop;

  const harvested = applyPlayerAction(state, {
    type: "HARVEST",
    tileId: "tile-2-1",
  });

  assert.equal(harvested.score, 0);
  assert.deepEqual(harvested.tiles.find((tile) => tile.id === "tile-2-1").crop, cropBefore);
  assert.match(harvested.feedback.message, /no irrigation connection/);
});

test("terminal resolution is deterministic at the timer boundary", () => {
  let state = startLevelTwo();
  state = {
    ...state,
    score: state.level.objective.targetScore - 8,
    harvestedTiles: { "tile-3-2": 1 },
    timer: { ...state.timer, remainingMs: 50 },
    tiles: state.tiles.map((tile) => (
      tile.id === "tile-2-1"
        ? {
          ...tile,
          crop: {
            type: "turnip",
            growthMs: 3000,
            droughtMs: 0,
            status: "mature",
            waterStatus: "mature",
          },
        }
        : tile
    )),
  };
  const harvestedBeforeTick = applyPlayerAction(state, {
    type: "HARVEST",
    tileId: "tile-2-1",
  });
  assert.equal(harvestedBeforeTick.phase, GAME_PHASE.LEVEL_WON);
  assert.equal(harvestedBeforeTick.timer.remainingMs, 50);
  assert.strictEqual(advanceSimulation(harvestedBeforeTick, 50), harvestedBeforeTick);

  const simultaneousConditions = {
    ...state,
    score: state.level.objective.targetScore,
    water: { ...state.water, available: 0 },
    seeds: { ...state.seeds, available: 0 },
    tiles: state.tiles.map((tile) => ({ ...tile, crop: null })),
  };
  assert.equal(isLevelObjectiveComplete(simultaneousConditions), true);
  const timedOut = advanceSimulation(simultaneousConditions, 50);

  assert.equal(timedOut.phase, GAME_PHASE.LEVEL_LOST);
  assert.equal(timedOut.outcome.reason, "time");
  assert.equal(timedOut.timer.remainingMs, 0);
  assert.strictEqual(
    applyPlayerAction(timedOut, { type: "HARVEST", tileId: "tile-2-1" }),
    timedOut,
  );
});

test("score bonuses clamp water to capacity and never award time on a loss", () => {
  const initial = createInitialGameState();
  const overfilled = {
    ...initial,
    score: 6,
    water: { available: 50, capacity: 40 },
    level: {
      ...initial.level,
      timer: { enabled: true, durationMs: 10000 },
    },
    timer: { ...initial.timer, remainingMs: 1999 },
  };
  assert.deepEqual(calculateScoreBreakdown(overfilled, true), {
    harvestYield: 6,
    objectiveBonus: 25,
    waterEfficiencyBonus: 20,
    timeBonus: 1,
    total: 52,
  });

  const emptyTank = {
    ...overfilled,
    water: { available: -1, capacity: 0 },
  };
  assert.deepEqual(calculateScoreBreakdown(emptyTank, false), {
    harvestYield: 6,
    objectiveBonus: 0,
    waterEfficiencyBonus: 0,
    timeBonus: 0,
    total: 6,
  });
});

test("restarting after a gate shift restores every Level 2 run value", () => {
  let unlockedLevelOne = transitionGameState(createInitialGameState(), { type: "START" });
  unlockedLevelOne = {
    ...unlockedLevelOne,
    score: unlockedLevelOne.level.objective.targetScore,
  };
  unlockedLevelOne = transitionGameState(unlockedLevelOne, { type: "WIN" });
  const cleanLevelTwo = transitionGameState(unlockedLevelOne, { type: "ADVANCE" });

  let active = applyPlayerAction(cleanLevelTwo, {
    type: "IRRIGATE",
    tileId: "tile-1-1",
  });
  active = applyPlayerAction(active, {
    type: "PLANT",
    tileId: "tile-2-1",
    cropId: "turnip",
  });
  active = advanceFor(active, active.level.geometryShift.intervalMs);

  assert.equal(active.geometry.shiftCount, 1);
  assert.ok(active.timer.elapsedMs > 0);
  assert.ok(active.water.available < cleanLevelTwo.water.available);
  assert.ok(active.tiles.some((tile) => tile.crop !== null));

  const restarted = transitionGameState(active, { type: "RESTART" });

  assert.equal(restarted.phase, GAME_PHASE.PLAYING);
  assert.equal(restarted.levelIndex, cleanLevelTwo.levelIndex);
  assert.equal(restarted.score, 0);
  assert.deepEqual(restarted.tiles, cleanLevelTwo.tiles);
  assert.deepEqual(restarted.water, cleanLevelTwo.water);
  assert.deepEqual(restarted.seeds, cleanLevelTwo.seeds);
  assert.deepEqual(restarted.timer, cleanLevelTwo.timer);
  assert.deepEqual(restarted.geometry, cleanLevelTwo.geometry);
  assert.deepEqual(restarted.hazards, cleanLevelTwo.hazards);
  assert.deepEqual(restarted.harvestedCrops, {});
  assert.deepEqual(restarted.harvestedTiles, {});
  assert.equal(restarted.feedback, null);
  assert.equal(restarted.outcome, null);
  assert.deepEqual(restarted.campaignProgress, cleanLevelTwo.campaignProgress);
});
