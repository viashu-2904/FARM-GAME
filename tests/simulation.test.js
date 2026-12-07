import assert from "node:assert/strict";
import test from "node:test";
import { renderGame } from "../src/rendering/canvas-renderer.js";
import { CROP_DEFINITIONS } from "../src/levels/crops.js";
import {
  applyPlayerAction,
  advanceSimulation,
  getIrrigationPlacementPlan,
} from "../src/simulation/rules.js";
import { canPlantOnTile, isCropConnectedToWater } from "../src/simulation/placement.js";
import {
  createInitialGameState,
  GAME_PHASE,
  isLevelObjectiveComplete,
  transitionGameState,
} from "../src/state/game-state.js";

function startLevel() {
  return transitionGameState(createInitialGameState(), { type: "START" });
}

function startTimedLevel() {
  let state = startLevel();
  state = {
    ...state,
    score: state.level.objective.targetScore,
    harvestedTiles: Object.fromEntries(
      (state.level.objective.requiredHarvestTiles || []).map(({ tileId, count }) => [tileId, count]),
    ),
  };
  state = transitionGameState(state, { type: "WIN" });
  state = transitionGameState(state, { type: "ADVANCE" });
  return applyPlayerAction(state, { type: "IRRIGATE", tileId: "tile-1-1" });
}

function startLevelThree() {
  let state = startLevel();
  for (let levelIndex = 0; levelIndex < 2; levelIndex += 1) {
    state = { ...state, score: state.level.objective.targetScore };
    state = {
      ...state,
      harvestedTiles: Object.fromEntries(
        (state.level.objective.requiredHarvestTiles || []).map(({ tileId, count }) => [tileId, count]),
      ),
    };
    state = transitionGameState(state, { type: "WIN" });
    state = transitionGameState(state, { type: "ADVANCE" });
  }
  return state;
}

function startLevelFour() {
  let state = startLevelThree();
  state = {
    ...state,
    score: state.level.objective.targetScore,
    harvestedCrops: Object.fromEntries(
      state.level.objective.requiredCrops.map(({ cropId, count }) => [cropId, count]),
    ),
  };
  state = transitionGameState(state, { type: "WIN" });
  return transitionGameState(state, { type: "ADVANCE" });
}

function runFixedSteps(state, durationMs) {
  for (let elapsed = 0; elapsed < durationMs; elapsed += 50) {
    state = advanceSimulation(state, 50);
  }
  return state;
}

test("First Furrow is a repeatable, no-pressure tutorial win with predictable water use", () => {
  let state = startLevel();
  state = applyPlayerAction(state, {
    type: "IRRIGATE",
    tileId: "tile-1-1",
  });
  state = applyPlayerAction(state, {
    type: "PLANT",
    tileId: "tile-2-1",
    cropId: "turnip",
  });
  state = runFixedSteps(state, CROP_DEFINITIONS.turnip.growthDurationMs);

  assert.equal(state.tiles.find((tile) => tile.id === "tile-2-1").crop.status, "mature");
  assert.ok(Math.abs(state.water.available - 37.2) < 1e-8);
  assert.equal(state.level.timer.enabled, false);

  state = applyPlayerAction(state, {
    type: "HARVEST",
    tileId: "tile-2-1",
  });

  assert.equal(state.phase, GAME_PHASE.LEVEL_WON);
  assert.equal(state.outcome.score, 51);
  assert.ok(Math.abs(state.outcome.waterRemaining - 37.2) < 1e-8);
});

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
    - state.level.difficulty.irrigationSetupCost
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
  assert.deepEqual(paused.geometry, state.geometry);

  const almostOutOfTime = {
    ...state,
    timer: { ...state.timer, remainingMs: 50 },
  };
  const lost = advanceSimulation(almostOutOfTime, 50);
  assert.equal(lost.phase, GAME_PHASE.LEVEL_LOST);
  assert.equal(lost.outcome.reason, "time");
});

test("resource loss waits for viable crops and unused seeds, then records an exact failure", () => {
  const ready = startLevel();
  const noWaterYet = {
    ...ready,
    water: { ...ready.water, available: 0 },
  };
  const canStillPlant = advanceSimulation(noWaterYet, 50);
  assert.equal(canStillPlant.phase, GAME_PHASE.PLAYING);

  const exhausted = {
    ...canStillPlant,
    seeds: { ...canStillPlant.seeds, available: 0 },
  };
  const lost = advanceSimulation(exhausted, 50);
  assert.equal(lost.phase, GAME_PHASE.LEVEL_LOST);
  assert.equal(lost.outcome.reason, "resources");
  assert.equal(lost.outcome.scoreBreakdown.objectiveBonus, 0);

  const growingCrop = {
    ...exhausted,
    tiles: exhausted.tiles.map((tile) => tile.id === "tile-2-1"
      ? {
        ...tile,
        crop: {
          type: "turnip",
          growthMs: 100,
          droughtMs: 0,
          status: "growing",
          waterStatus: "stored-moisture",
        },
      }
      : tile),
  };
  assert.equal(advanceSimulation(growingCrop, 50).phase, GAME_PHASE.PLAYING);
});

test("the Level 2 gate telegraphs, blocks channels, and restores their flow on schedule", () => {
  let state = startTimedLevel();
  const gateChannelId = "tile-2-2";
  assert.equal(state.tiles.find((tile) => tile.id === gateChannelId).terrain, "obstacle");
  const blockedCrop = applyPlayerAction(state, {
    type: "PLANT",
    tileId: gateChannelId,
    cropId: "turnip",
  });
  assert.match(blockedCrop.feedback.message, /obstacle terrain/);
  assert.match(
    getIrrigationPlacementPlan(state, "tile-3-2", "route").error,
    /No legal orthogonal route/,
  );

  const route = getIrrigationPlacementPlan(state, "tile-1-2", "route");
  assert.equal(route.error, null);
  state = applyPlayerAction(state, {
    type: "IRRIGATE_ROUTE",
    tileId: "tile-1-2",
  });
  assert.equal(state.tiles.find((tile) => tile.id === "tile-1-2").irrigation.connected, true);

  state = runFixedSteps(state, state.level.geometryShift.intervalMs - 50);
  assert.equal(state.geometry.shiftCount, 0);
  assert.equal(state.geometry.elapsedMs, state.level.geometryShift.intervalMs - 50);

  state = advanceSimulation(state, 50);
  assert.equal(state.geometry.shiftCount, 1);
  assert.equal(state.geometry.phaseIndex, 1);
  assert.equal(state.tiles.find((tile) => tile.id === gateChannelId).geometryBlocked, false);
  assert.equal(getIrrigationPlacementPlan(state, "tile-3-2", "route").error, null);
  state = applyPlayerAction(state, { type: "IRRIGATE", tileId: gateChannelId });
  assert.equal(state.tiles.find((tile) => tile.id === gateChannelId).irrigation.connected, true);
  assert.equal(
    state.tiles.find((tile) => tile.id === gateChannelId).irrigation.baseTerrain,
    state.level.terrainMap[2][2],
  );

  state = runFixedSteps(state, state.level.geometryShift.intervalMs);
  const blockedChannel = state.tiles.find((tile) => tile.id === gateChannelId);
  assert.equal(state.geometry.phaseIndex, 0);
  assert.equal(blockedChannel.geometryBlocked, true);
  assert.equal(blockedChannel.irrigation.connected, false);

  state = runFixedSteps(state, state.level.geometryShift.intervalMs);
  const reopenedChannel = state.tiles.find((tile) => tile.id === gateChannelId);
  assert.equal(state.geometry.phaseIndex, 1);
  assert.equal(reopenedChannel.geometryBlocked, false);
  assert.equal(reopenedChannel.irrigation.connected, true);
});

test("Level 2 requires harvesting the lower bed after the gate opens", () => {
  let state = startTimedLevel();
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-1-2", cropId: "melon" });
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-2-1", cropId: "melon" });
  state = runFixedSteps(state, 9000);
  assert.equal(state.tiles.find((tile) => tile.id === "tile-1-2").crop.status, "mature");
  assert.equal(state.tiles.find((tile) => tile.id === "tile-2-1").crop.status, "mature");

  state = applyPlayerAction(state, { type: "HARVEST", tileId: "tile-1-2" });
  state = applyPlayerAction(state, { type: "HARVEST", tileId: "tile-2-1" });
  assert.equal(state.score, 60);
  assert.equal(isLevelObjectiveComplete(state), false);
  assert.equal(state.phase, GAME_PHASE.PLAYING);

  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-1-2", cropId: "turnip" });
  state = runFixedSteps(state, 3000);
  state = applyPlayerAction(state, { type: "HARVEST", tileId: "tile-1-2" });
  assert.equal(state.score, 68);
  assert.equal(isLevelObjectiveComplete(state), false);
  assert.equal(state.phase, GAME_PHASE.PLAYING);
  assert.deepEqual(state.harvestedTiles, { "tile-1-2": 2, "tile-2-1": 1 });

  state = runFixedSteps(state, 3000);
  assert.equal(state.geometry.phaseIndex, 1);
  const gateRoute = getIrrigationPlacementPlan(state, "tile-2-2", "route");
  assert.equal(gateRoute.error, null);
  state = applyPlayerAction(state, { type: "IRRIGATE_ROUTE", tileId: "tile-2-2" });
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-3-2", cropId: "turnip" });
  state = runFixedSteps(state, 3000);
  assert.ok(Math.abs(state.water.available - 17.12) < 1e-8);
  state = applyPlayerAction(state, { type: "HARVEST", tileId: "tile-3-2" });

  assert.equal(state.phase, GAME_PHASE.LEVEL_WON);
  assert.equal(state.score, 76);
  assert.equal(state.timer.remainingMs, 27000);
  assert.equal(state.outcome.score, 137);
  assert.ok(Math.abs(state.outcome.waterRemaining - 17.12) < 1e-8);
  assert.deepEqual(state.harvestedTiles, {
    "tile-1-2": 2,
    "tile-2-1": 1,
    "tile-3-2": 1,
  });
  assert.ok(state.water.available >= 0);
});

test("the documented Level 2 gate route wins with its exact water and score ledger", () => {
  let state = startTimedLevel();
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-1-2", cropId: "melon" });
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-2-1", cropId: "melon" });
  state = runFixedSteps(state, 9000);
  state = applyPlayerAction(state, { type: "HARVEST", tileId: "tile-1-2" });
  state = applyPlayerAction(state, { type: "HARVEST", tileId: "tile-2-1" });
  state = runFixedSteps(state, 6000);
  assert.equal(state.geometry.phaseIndex, 1);

  const route = getIrrigationPlacementPlan(state, "tile-2-2", "route");
  assert.equal(route.error, null);
  state = applyPlayerAction(state, { type: "IRRIGATE_ROUTE", tileId: "tile-2-2" });
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-3-2", cropId: "turnip" });
  state = runFixedSteps(state, 3000);
  state = applyPlayerAction(state, { type: "HARVEST", tileId: "tile-3-2" });

  assert.equal(state.phase, GAME_PHASE.LEVEL_WON);
  assert.equal(state.score, 68);
  assert.equal(state.timer.remainingMs, 27000);
  assert.equal(state.outcome.score, 129);
  assert.ok(Math.abs(state.water.available - 17.62) < 1e-8);
});

test("Level 3's upper and lower irrigation routes both support the required mixed harvest", () => {
  const strategies = [
    {
      targetId: "tile-2-2",
      cropTiles: ["tile-1-1", "tile-2-1", "tile-3-2"],
      expectedRouteLength: 5,
      expectedSetupWater: 12.5,
      expectedWaterRemaining: 7.02,
    },
    {
      targetId: "tile-4-2",
      cropTiles: ["tile-3-2", "tile-3-4", "tile-4-1"],
      expectedRouteLength: 6,
      expectedSetupWater: 15,
      expectedWaterRemaining: 3.44,
    },
  ];

  for (const strategy of strategies) {
    let state = startLevelThree();
    const initiallyIrrigatedPlots = state.tiles.filter((tile) => (
      canPlantOnTile(tile) && isCropConnectedToWater(tile, state.tiles)
    ));
    assert.equal(initiallyIrrigatedPlots.length, 1);
    const plan = getIrrigationPlacementPlan(state, strategy.targetId, "route");
    assert.equal(plan.error, null);
    assert.equal(plan.tileIds.length, strategy.expectedRouteLength);
    assert.equal(plan.waterCost, strategy.expectedSetupWater);
    state = applyPlayerAction(state, {
      type: "IRRIGATE_ROUTE",
      tileId: strategy.targetId,
    });

    for (const [index, cropId] of ["turnip", "bean", "melon"].entries()) {
      state = applyPlayerAction(state, {
        type: "PLANT",
        tileId: strategy.cropTiles[index],
        cropId,
      });
      assert.notEqual(state.tiles.find((tile) => tile.id === strategy.cropTiles[index]).crop, null);
    }

    state = runFixedSteps(state, 9000);
    assert.ok(strategy.cropTiles.every((tileId) => (
      state.tiles.find((tile) => tile.id === tileId).crop.status === "mature"
    )));
    assert.equal(state.level.timer.enabled, false);
    assert.ok(Math.abs(state.water.available - strategy.expectedWaterRemaining) < 1e-8);

    for (const tileId of strategy.cropTiles) {
      state = applyPlayerAction(state, { type: "HARVEST", tileId });
    }

    assert.equal(state.phase, GAME_PHASE.LEVEL_WON);
    assert.equal(state.score, 52);
    assert.deepEqual(state.harvestedCrops, { turnip: 1, bean: 1, melon: 1 });
    assert.ok(state.water.available > 0);
  }
});

test("the untimed ridge level advances hazards without timing out", () => {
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

  assert.equal(state.level.timer.enabled, false);
  state = advanceSimulation(state, 50000);
  assert.equal(state.phase, GAME_PHASE.PLAYING);
  assert.equal(state.timer.elapsedMs, 50000);
  assert.equal(state.timer.remainingMs, 0);
  assert.ok(state.hazards.count > 0);
  assert.equal(state.outcome, null);
});

test("Level 4's south-bend mixed harvest survives a gate shift and wins with time to spare", () => {
  let state = startLevelFour();
  assert.equal(state.level.id, "final-harvest");
  assert.equal(state.level.timer.durationMs, 42000);
  assert.equal(state.tiles.find((tile) => tile.id === "tile-2-1").terrain, "obstacle");

  const route = getIrrigationPlacementPlan(state, "tile-4-2", "route");
  assert.equal(route.error, null);
  assert.equal(route.tileIds.length, 5);
  assert.equal(route.waterCost, 15);
  state = applyPlayerAction(state, {
    type: "IRRIGATE_ROUTE",
    tileId: "tile-4-2",
  });
  assert.ok(route.tileIds.every((tileId) => (
    state.tiles.find((tile) => tile.id === tileId).irrigation.connected
  )));

  state = runFixedSteps(state, 4000);
  const crops = [
    ["tile-3-1", "turnip"],
    ["tile-4-3", "bean"],
    ["tile-5-0", "melon"],
    ["tile-5-1", "bean"],
  ];
  for (const [tileId, cropId] of crops) {
    state = applyPlayerAction(state, { type: "PLANT", tileId, cropId });
    assert.notEqual(state.tiles.find((tile) => tile.id === tileId).crop, null);
  }

  state = runFixedSteps(state, 6000);
  assert.equal(state.geometry.phaseIndex, 0);
  assert.equal(state.geometry.elapsedMs, 10000);
  state = runFixedSteps(state, 3000);
  assert.ok(crops.every(([tileId]) => (
    state.tiles.find((tile) => tile.id === tileId).crop.status === "mature"
  )));

  state = runFixedSteps(state, 2000);
  assert.equal(state.geometry.shiftCount, 1);
  assert.equal(state.geometry.phaseIndex, 1);
  assert.equal(state.tiles.find((tile) => tile.id === "tile-2-1").terrain, "soil");
  assert.equal(state.tiles.find((tile) => tile.id === "tile-2-4").terrain, "obstacle");
  assert.ok(route.tileIds.every((tileId) => (
    state.tiles.find((tile) => tile.id === tileId).irrigation.connected
  )));
  assert.equal(state.hazards.count, 1);
  assert.ok(Math.abs(state.water.available - 1) < 1e-8);

  for (const [tileId] of crops) {
    state = applyPlayerAction(state, { type: "HARVEST", tileId });
  }

  assert.equal(state.phase, GAME_PHASE.LEVEL_WON);
  assert.equal(state.score, 66);
  assert.deepEqual(state.harvestedCrops, { turnip: 1, bean: 2, melon: 1 });
  assert.equal(state.timer.remainingMs, 27000);
  assert.equal(state.outcome.score, 118);
  assert.ok(state.water.available >= 0);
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
