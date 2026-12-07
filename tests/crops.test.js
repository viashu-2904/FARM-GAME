import assert from "node:assert/strict";
import test from "node:test";
import {
  CROP_DEFINITIONS,
  getCropVisualStage,
  isCropAvailable,
} from "../src/levels/crops.js";
import { CAMPAIGN_LEVELS } from "../src/levels/campaign.js";
import {
  applyPlayerAction,
  advanceSimulation,
  getCropPlacementError,
  getCropStatusMessage,
} from "../src/simulation/rules.js";
import { createInitialGameState, transitionGameState } from "../src/state/game-state.js";

function startLevel(index = 0) {
  let state = transitionGameState(createInitialGameState(), { type: "START" });
  for (let levelIndex = 0; levelIndex < index; levelIndex += 1) {
    state = { ...state, score: state.level.objective.targetScore };
    state = transitionGameState(state, { type: "WIN" });
    state = transitionGameState(state, { type: "ADVANCE" });
  }
  return state;
}

function advance(state, durationMs) {
  for (let elapsed = 0; elapsed < durationMs; elapsed += 50) {
    state = advanceSimulation(state, 50);
  }
  return state;
}

function connectStarterChannel(state) {
  return applyPlayerAction(state, {
    type: "IRRIGATE",
    tileId: "tile-1-1",
  });
}

test("crop definitions provide distinct costs, growth, water, drought, yield, stages, and availability", () => {
  const crops = Object.values(CROP_DEFINITIONS);
  assert.equal(crops.length, 3);

  for (const crop of crops) {
    assert.ok(crop.name);
    assert.ok(crop.visualStages.length >= 2);
    assert.ok(crop.growthDurationMs > 0);
    assert.ok(crop.waterPerGrowthCycle > 0);
    assert.ok(crop.droughtToleranceMs >= 0);
    assert.ok(crop.seedCost > 0);
    assert.ok(crop.scoreValue > 0);
    assert.ok(CAMPAIGN_LEVELS.some((level) => level.availableCrops.includes(crop.id)));
    assert.equal(getCropVisualStage(crop, 0), crop.visualStages[0]);
  }

  assert.equal(new Set(crops.map((crop) => crop.growthDurationMs)).size, 3);
  assert.equal(new Set(crops.map((crop) => crop.waterPerGrowthCycle)).size, 3);
  assert.equal(new Set(crops.map((crop) => crop.seedCost)).size, 3);
  assert.equal(new Set(crops.map((crop) => crop.scoreValue)).size, 3);
  assert.equal(isCropAvailable("melon", "first-furrow"), false);
  assert.equal(isCropAvailable("melon", "better-rows"), true);

  for (const crop of crops) {
    const dominated = crops.some((other) => (
      other !== crop
      && other.seedCost <= crop.seedCost
      && other.growthDurationMs <= crop.growthDurationMs
      && other.waterPerGrowthCycle <= crop.waterPerGrowthCycle
      && other.droughtToleranceMs >= crop.droughtToleranceMs
      && other.scoreValue >= crop.scoreValue
      && (
        other.seedCost < crop.seedCost
        || other.growthDurationMs < crop.growthDurationMs
        || other.waterPerGrowthCycle < crop.waterPerGrowthCycle
        || other.droughtToleranceMs > crop.droughtToleranceMs
        || other.scoreValue > crop.scoreValue
      )
    ));
    assert.equal(dominated, false, `${crop.name} should offer a distinct trade-off`);
  }
});

test("planting uses the selected definition, charges seeds, and enforces level availability", () => {
  const state = startLevel();
  const bean = CROP_DEFINITIONS.bean;
  const planted = applyPlayerAction(state, {
    type: "PLANT",
    tileId: "tile-2-1",
    cropId: bean.id,
  });
  const crop = planted.tiles.find((tile) => tile.id === "tile-2-1").crop;

  assert.deepEqual(crop, {
    type: "bean",
    growthMs: 0,
    droughtMs: 0,
    status: "planted",
    waterStatus: "waiting",
  });
  assert.equal(planted.seeds.available, state.seeds.available - bean.seedCost);
  assert.equal(getCropVisualStage(bean, crop.growthMs).name, "Sprout");

  const unavailable = applyPlayerAction(state, {
    type: "PLANT",
    tileId: "tile-2-1",
    cropId: "melon",
  });
  assert.match(unavailable.feedback.message, /not available in this level/);
  assert.equal(unavailable.seeds.available, state.seeds.available);

  const nextLevel = startLevel(1);
  const melonPlanting = applyPlayerAction(nextLevel, {
    type: "PLANT",
    tileId: "tile-2-1",
    cropId: "melon",
  });
  assert.equal(melonPlanting.tiles.find((tile) => tile.id === "tile-2-1").crop.type, "melon");
});

test("crop water demand, drought tolerance, and harvest score come from crop data", () => {
  const turnip = CROP_DEFINITIONS.turnip;
  let irrigated = connectStarterChannel(startLevel());
  irrigated = {
    ...irrigated,
    level: {
      ...irrigated.level,
      objective: { ...irrigated.level.objective, targetScore: 100 },
    },
  };
  irrigated = applyPlayerAction(irrigated, {
    type: "PLANT",
    tileId: "tile-2-1",
    cropId: turnip.id,
  });
  irrigated = advance(irrigated, turnip.growthDurationMs);

  const ripeTurnip = irrigated.tiles.find((tile) => tile.id === "tile-2-1").crop;
  assert.equal(ripeTurnip.growthMs, turnip.growthDurationMs);
  assert.equal(ripeTurnip.status, "mature");
  assert.ok(Math.abs(
    irrigated.water.available
    - (
      irrigated.level.startingWater
      - irrigated.level.difficulty.irrigationSetupCost
      - irrigated.level.difficulty.channelWaterPerSecond * 3
      - turnip.waterPerGrowthCycle
    ),
  ) < 1e-8);
  irrigated = applyPlayerAction(irrigated, { type: "HARVEST", tileId: "tile-2-1" });
  assert.equal(irrigated.score, turnip.scoreValue);
  assert.equal(irrigated.tiles.find((tile) => tile.id === "tile-2-1").crop, null);
  assert.match(irrigated.feedback.message, /Harvested Turnip: \+8 points/);
  irrigated = applyPlayerAction(irrigated, { type: "HARVEST", tileId: "tile-2-1" });
  assert.equal(irrigated.score, turnip.scoreValue);
  assert.match(irrigated.feedback.message, /no crop/);

  const bean = CROP_DEFINITIONS.bean;
  let dry = startLevel();
  dry = applyPlayerAction(dry, {
    type: "PLANT",
    tileId: "tile-2-4",
    cropId: bean.id,
  });
  dry = advance(dry, bean.droughtToleranceMs + 1000);
  const dryBean = dry.tiles.find((tile) => tile.id === "tile-2-4").crop;
  assert.equal(dryBean.growthMs, bean.droughtToleranceMs);
  assert.equal(dryBean.droughtMs, bean.droughtToleranceMs);
  assert.equal(dryBean.status, "withered");
  const failedHarvest = applyPlayerAction(dry, { type: "HARVEST", tileId: "tile-2-4" });
  assert.equal(failedHarvest.score, 0);
  assert.equal(failedHarvest.tiles.find((tile) => tile.id === "tile-2-4").crop, null);
  assert.match(failedHarvest.feedback.message, /No yield/);
});

test("each irrigated crop consumes its own configured full-cycle water amount", () => {
  for (const cropId of ["turnip", "bean"]) {
    const definition = CROP_DEFINITIONS[cropId];
    let state = connectStarterChannel(startLevel());
    state = applyPlayerAction(state, {
      type: "PLANT",
      tileId: "tile-2-1",
      cropId,
    });
    state = advance(state, definition.growthDurationMs);

    const channelUpkeep = state.level.difficulty.channelWaterPerSecond
      * definition.growthDurationMs / 1000;
    assert.ok(Math.abs(
      state.water.available
      - (
        state.level.startingWater
        - state.level.difficulty.irrigationSetupCost
        - channelUpkeep
        - definition.waterPerGrowthCycle
      ),
    ) < 1e-8);
  }
});

test("planting, routing water, growing, and harvesting completes one crop lifecycle", () => {
  let state = startLevel();
  state = applyPlayerAction(state, {
    type: "PLANT",
    tileId: "tile-1-4",
    cropId: "turnip",
  });
  let cropTile = state.tiles.find((tile) => tile.id === "tile-1-4");
  assert.equal(cropTile.crop.status, "planted");
  assert.match(getCropStatusMessage(state, cropTile), /no irrigation connection/);
  assert.match(getCropPlacementError(state, cropTile, null), /no irrigation connection/);

  state = applyPlayerAction(state, {
    type: "IRRIGATE_ROUTE",
    tileId: "tile-2-4",
  });
  assert.match(state.feedback.message, /Route placed/);
  state = advance(state, CROP_DEFINITIONS.turnip.growthDurationMs);
  cropTile = state.tiles.find((tile) => tile.id === "tile-1-4");
  assert.equal(cropTile.crop.status, "mature");
  assert.match(getCropStatusMessage(state, cropTile), /ripe.*8 points/);

  state = applyPlayerAction(state, { type: "HARVEST", tileId: cropTile.id });
  assert.equal(state.score, CROP_DEFINITIONS.turnip.scoreValue);
  assert.equal(state.tiles.find((tile) => tile.id === cropTile.id).crop, null);
});

test("insufficient water reports its cause and watering relieves drought stress", () => {
  let state = connectStarterChannel(startLevel());
  state = applyPlayerAction(state, {
    type: "PLANT",
    tileId: "tile-2-1",
    cropId: "turnip",
  });
  state = {
    ...state,
    water: { ...state.water, available: 0 },
  };
  state = advance(state, 50);
  let cropTile = state.tiles.find((tile) => tile.id === "tile-2-1");
  assert.equal(cropTile.crop.waterStatus, "insufficient-water");
  assert.match(getCropStatusMessage(state, cropTile), /insufficient water/);
  assert.equal(cropTile.crop.droughtMs, 50);

  state = {
    ...state,
    water: { ...state.water, available: 10 },
  };
  state = advance(state, 50);
  cropTile = state.tiles.find((tile) => tile.id === "tile-2-1");
  assert.equal(cropTile.crop.droughtMs, 0);
  assert.equal(cropTile.crop.waterStatus, "irrigated");
});

test("seed shortage rejects planting without consuming seeds or changing the tile", () => {
  const state = {
    ...startLevel(),
    seeds: { available: 0, capacity: 8 },
  };
  const rejected = applyPlayerAction(state, {
    type: "PLANT",
    tileId: "tile-2-1",
    cropId: "turnip",
  });

  assert.match(rejected.feedback.message, /Not enough seeds/);
  assert.equal(rejected.tiles.find((tile) => tile.id === "tile-2-1").crop, null);
  assert.equal(rejected.seeds.available, 0);
});
