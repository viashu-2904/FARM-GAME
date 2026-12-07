import assert from "node:assert/strict";
import test from "node:test";
import {
  createTileAction,
  getTileAtPointer,
  gridToScreen,
  screenToGrid,
} from "../src/input/controls.js";
import { CAMPAIGN_LEVELS, TERRAIN } from "../src/levels/campaign.js";
import {
  applyPlayerAction,
  advanceSimulation,
  getIrrigationPlacementPlan,
} from "../src/simulation/rules.js";
import {
  canPlaceIrrigationChannel,
  canPlantOnTile,
  findIrrigationRoute,
  isCropConnectedToWater,
} from "../src/simulation/placement.js";
import { createInitialGameState, GAME_PHASE, transitionGameState } from "../src/state/game-state.js";

const level = CAMPAIGN_LEVELS[0];

function startLevel() {
  return transitionGameState(createInitialGameState(), { type: "START" });
}

function createCanvas(width, height) {
  return {
    getBoundingClientRect() {
      return { left: 23, top: 17, width, height };
    },
  };
}

test("campaign data includes every terrain type and Level 1 starts without a channel", () => {
  const state = createInitialGameState();
  const terrain = new Set(CAMPAIGN_LEVELS.flatMap((level) => level.terrainMap.flat()));

  assert.deepEqual(terrain, new Set(Object.values(TERRAIN)));
  const source = state.tiles.find((tile) => tile.terrain === TERRAIN.WATER_SOURCE);
  const channel = state.tiles.find((tile) => tile.terrain === TERRAIN.IRRIGATION_CHANNEL);
  assert.ok(source);
  assert.equal(channel, undefined);
  assert.equal(CAMPAIGN_LEVELS[1].terrainMap[1][1], TERRAIN.IRRIGATION_CHANNEL);
});

test("grid and screen conversion round-trip on wide, narrow, and letterboxed canvases", () => {
  for (const [width, height] of [[390, 219.375], [320, 180], [1440, 810], [500, 500]]) {
    const canvas = createCanvas(width, height);
    const point = gridToScreen(canvas, 2, 1, level);

    assert.deepEqual(screenToGrid(canvas, point.x, point.y, level), { row: 2, column: 1 });
    assert.equal(getTileAtPointer(canvas, point.x, point.y, level, createInitialGameState().tiles), "tile-2-1");

    const scale = Math.min(width / 960, height / 540);
    assert.equal(
      screenToGrid(canvas, point.x + (76 / 2 + 4) * scale, point.y, level),
      null,
    );
    assert.equal(screenToGrid(canvas, 22, 17, level), null);
    assert.equal(gridToScreen(canvas, -1, 0, level), null);
  }
});

test("terrain, crop, and channel occupancy reject invalid placements with feedback", () => {
  let state = startLevel();
  const startingWater = state.water.available;

  for (const tileId of ["tile-0-0", "tile-1-0", "tile-1-3", "tile-2-3"]) {
    const rejectedCrop = applyPlayerAction(state, { type: "PLANT", tileId });
    assert.notEqual(rejectedCrop.feedback, null);
    assert.equal(rejectedCrop.tiles.find((tile) => tile.id === tileId).crop, null);

    const rejectedChannel = applyPlayerAction(state, { type: "IRRIGATE", tileId });
    assert.notEqual(rejectedChannel.feedback, null);
    assert.equal(
      rejectedChannel.tiles.find((tile) => tile.id === tileId).terrain,
      state.tiles.find((tile) => tile.id === tileId).terrain,
    );
    assert.equal(rejectedChannel.water.available, startingWater);
  }

  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-2-1" });
  assert.ok(state.tiles.find((tile) => tile.id === "tile-2-1").crop);
  const channelOnCrop = applyPlayerAction(state, { type: "IRRIGATE", tileId: "tile-2-1" });
  assert.match(channelOnCrop.feedback.message, /empty tile/);
  assert.equal(channelOnCrop.water.available, startingWater);

  state = applyPlayerAction(state, { type: "IRRIGATE", tileId: "tile-2-2" });
  assert.equal(state.tiles.find((tile) => tile.id === "tile-2-2").terrain, TERRAIN.IRRIGATION_CHANNEL);
  const cropOnChannel = applyPlayerAction(state, { type: "PLANT", tileId: "tile-2-2" });
  assert.match(cropOnChannel.feedback.message, /occupied/);
  assert.equal(cropOnChannel.tiles.find((tile) => tile.id === "tile-2-2").crop, null);

  const offGrid = applyPlayerAction(state, { type: "PLANT", tileId: "not-a-tile" });
  assert.match(offGrid.feedback.message, /outside the farm grid/);
  assert.equal(offGrid.tiles.length, state.tiles.length);
});

test("channels route orthogonally from sources and cannot cross obstacles", () => {
  let state = startLevel();
  state = applyPlayerAction(state, { type: "IRRIGATE", tileId: "tile-1-1" });
  assert.equal(state.tiles.find((tile) => tile.id === "tile-1-1").irrigation.connected, true);

  state = applyPlayerAction(state, { type: "IRRIGATE", tileId: "tile-1-4" });
  assert.equal(state.tiles.find((tile) => tile.id === "tile-1-4").irrigation.connected, false);
  const blockedRoute = applyPlayerAction(state, { type: "IRRIGATE", tileId: "tile-1-3" });
  assert.match(blockedRoute.feedback.message, /obstacle terrain/);
  assert.equal(blockedRoute.tiles.find((tile) => tile.id === "tile-1-3").terrain, TERRAIN.OBSTACLE);

  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-2-4" });
  for (let step = 0; step < 80; step += 1) {
    state = advanceSimulation(state, 50);
  }
  const witheredCrop = state.tiles.find((tile) => tile.id === "tile-2-4").crop;
  assert.equal(witheredCrop.growthMs, 500);
  assert.equal(witheredCrop.status, "withered");
});

test("route preview matches atomic placement and connects adjacent crops", () => {
  assert.deepEqual(
    createTileAction("irrigate", "tile-2-4", "single"),
    { type: "IRRIGATE", tileId: "tile-2-4" },
  );
  assert.deepEqual(
    createTileAction("irrigate", "tile-2-4", "route"),
    { type: "IRRIGATE_ROUTE", tileId: "tile-2-4" },
  );

  let state = startLevel();
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-1-4" });
  const cropBefore = state.tiles.find((tile) => tile.id === "tile-1-4");
  assert.equal(isCropConnectedToWater(cropBefore, state.tiles), false);
  const dryStep = advanceSimulation(state, 50);
  const dryCrop = dryStep.tiles.find((tile) => tile.id === "tile-1-4").crop;
  assert.equal(dryCrop.droughtMs, 50);
  assert.equal(dryStep.water.available, state.water.available);

  const plan = getIrrigationPlacementPlan(state, "tile-2-4", "route");
  assert.equal(plan.error, null);
  assert.deepEqual(
    getIrrigationPlacementPlan(state, "tile-2-4", "route"),
    plan,
  );
  assert.ok(plan.tileIds.length > 1);
  assert.equal(
    plan.waterCost,
    plan.tileIds.length * state.level.difficulty.irrigationSetupCost,
  );
  assert.equal(plan.tileIds.includes("tile-1-3"), false);

  const shortOnWater = {
    ...state,
    water: { ...state.water, available: plan.waterCost - 1 },
  };
  const unaffordablePlan = getIrrigationPlacementPlan(shortOnWater, "tile-2-4", "route");
  assert.ok(unaffordablePlan.error);
  assert.deepEqual(unaffordablePlan.tileIds, plan.tileIds);
  const rejectedRoute = applyPlayerAction(shortOnWater, {
    type: "IRRIGATE_ROUTE",
    tileId: "tile-2-4",
  });
  assert.equal(rejectedRoute.water.available, shortOnWater.water.available);
  assert.ok(rejectedRoute.tiles.every((tile, index) => tile.terrain === shortOnWater.tiles[index].terrain));

  const routed = applyPlayerAction(state, {
    type: "IRRIGATE_ROUTE",
    tileId: "tile-2-4",
  });
  const placedIds = routed.tiles
    .filter((tile) => tile.terrain === TERRAIN.IRRIGATION_CHANNEL)
    .map((tile) => tile.id)
    .filter((id) => !state.tiles.find((tile) => tile.id === id).irrigation);
  assert.deepEqual(new Set(placedIds), new Set(plan.tileIds));
  assert.equal(routed.water.available, state.water.available - plan.waterCost);
  assert.ok(plan.tileIds.every((id) => (
    routed.tiles.find((tile) => tile.id === id).irrigation.connected
  )));
  const cropAfter = routed.tiles.find((tile) => tile.id === "tile-1-4");
  assert.equal(isCropConnectedToWater(cropAfter, routed.tiles), true);

  const grown = advanceSimulation(routed, 50);
  assert.ok(grown.tiles.find((tile) => tile.id === "tile-1-4").crop.growthMs > 0);

  const chargedAgain = applyPlayerAction(routed, {
    type: "IRRIGATE_ROUTE",
    tileId: "tile-2-4",
  });
  assert.equal(chargedAgain.water.available, routed.water.available);
});

test("blocked terrain prevents the route finder from crossing a barrier", () => {
  const tiles = [
    { id: "source", row: 0, column: 0, terrain: TERRAIN.WATER_SOURCE, crop: null, irrigation: null },
    { id: "obstacle", row: 0, column: 1, terrain: TERRAIN.OBSTACLE, crop: null, irrigation: null },
    { id: "target", row: 0, column: 2, terrain: TERRAIN.SOIL, crop: null, irrigation: null },
  ];

  assert.equal(findIrrigationRoute(tiles, "target"), null);
});

test("removing a channel restores its ground, recalculates flow, and refunds no water", () => {
  let state = startLevel();
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-1-4" });
  state = applyPlayerAction(state, { type: "IRRIGATE_ROUTE", tileId: "tile-2-4" });
  const waterAfterRoute = state.water.available;
  assert.ok(state.tiles.find((tile) => tile.id === "tile-2-4").irrigation.connected);

  const removed = applyPlayerAction(state, {
    type: "REMOVE_IRRIGATION",
    tileId: "tile-1-1",
  });
  assert.equal(removed.tiles.find((tile) => tile.id === "tile-1-1").terrain, TERRAIN.SOIL);
  assert.equal(removed.water.available, waterAfterRoute);
  assert.match(removed.feedback.message, /No setup water is refunded/);
  assert.ok(removed.tiles
    .filter((tile) => (
      tile.terrain === TERRAIN.IRRIGATION_CHANNEL
      && state.tiles.find((previous) => previous.id === tile.id).terrain !== TERRAIN.IRRIGATION_CHANNEL
    ))
    .every((tile) => tile.irrigation?.connected === false));
  assert.equal(
    isCropConnectedToWater(removed.tiles.find((tile) => tile.id === "tile-1-4"), removed.tiles),
    false,
  );
});

test("placement predicates block occupied and non-farm tiles", () => {
  let state = createInitialGameState();
  state = applyPlayerAction(
    transitionGameState(state, { type: "START" }),
    { type: "IRRIGATE", tileId: "tile-1-1" },
  );
  const boundary = state.tiles.find((tile) => tile.terrain === TERRAIN.BOUNDARY);
  const soil = state.tiles.find((tile) => tile.terrain === TERRAIN.SOIL);
  const channel = state.tiles.find((tile) => tile.terrain === TERRAIN.IRRIGATION_CHANNEL);

  assert.equal(canPlantOnTile(boundary), false);
  assert.equal(canPlaceIrrigationChannel(boundary), false);
  assert.equal(canPlantOnTile(soil), true);
  assert.equal(canPlaceIrrigationChannel(soil), true);
  assert.equal(canPlantOnTile(channel), false);
  assert.equal(canPlaceIrrigationChannel(channel), false);
});
