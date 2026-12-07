import assert from "node:assert/strict";
import test from "node:test";
import { getTileAtPointer, gridToScreen, screenToGrid } from "../src/input/controls.js";
import { CAMPAIGN_LEVELS, TERRAIN } from "../src/levels/campaign.js";
import { applyPlayerAction, advanceSimulation } from "../src/simulation/rules.js";
import { canPlaceIrrigationChannel, canPlantOnTile } from "../src/simulation/placement.js";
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

test("campaign board includes every supported terrain type and a connected source channel", () => {
  const state = createInitialGameState();
  const terrain = new Set(state.tiles.map((tile) => tile.terrain));

  assert.deepEqual(terrain, new Set(Object.values(TERRAIN)));
  const source = state.tiles.find((tile) => tile.terrain === TERRAIN.WATER_SOURCE);
  const channel = state.tiles.find((tile) => tile.terrain === TERRAIN.IRRIGATION_CHANNEL);
  assert.ok(source);
  assert.equal(channel.irrigation.connected, true);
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

  for (const tileId of ["tile-0-0", "tile-1-0", "tile-1-3", "tile-2-3", "tile-1-1"]) {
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
  state = applyPlayerAction(state, { type: "IRRIGATE", tileId: "tile-1-2" });
  assert.equal(state.tiles.find((tile) => tile.id === "tile-1-2").irrigation.connected, true);

  state = applyPlayerAction(state, { type: "IRRIGATE", tileId: "tile-1-4" });
  assert.equal(state.tiles.find((tile) => tile.id === "tile-1-4").irrigation.connected, false);
  const blockedRoute = applyPlayerAction(state, { type: "IRRIGATE", tileId: "tile-1-3" });
  assert.match(blockedRoute.feedback.message, /obstacle terrain/);
  assert.equal(blockedRoute.tiles.find((tile) => tile.id === "tile-1-3").terrain, TERRAIN.OBSTACLE);

  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-2-4" });
  for (let step = 0; step < 80; step += 1) {
    state = advanceSimulation(state, 50);
  }
  assert.equal(state.tiles.find((tile) => tile.id === "tile-2-4").crop.growthMs, 500);
});

test("placement predicates block occupied and non-farm tiles", () => {
  const state = createInitialGameState();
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
