import assert from "node:assert/strict";
import test from "node:test";
import { CAMPAIGN_LEVELS } from "../src/levels/campaign.js";
import { renderGame } from "../src/rendering/canvas-renderer.js";
import { applyPlayerAction, advanceSimulation } from "../src/simulation/rules.js";
import { createInitialGameState, transitionGameState } from "../src/state/game-state.js";

function startLevel() {
  return transitionGameState(createInitialGameState(), { type: "START" });
}

function simulate(state, durationMs) {
  for (let elapsed = 0; elapsed < durationMs; elapsed += 50) {
    state = advanceSimulation(state, 50);
  }
  return state;
}

test("every campaign level defines a finite starting water budget and capacity", () => {
  for (const level of CAMPAIGN_LEVELS) {
    assert.ok(Number.isFinite(level.startingWater));
    assert.ok(Number.isFinite(level.waterCapacity));
    assert.ok(level.startingWater >= 0);
    assert.ok(level.startingWater <= level.waterCapacity);
  }
});

test("placing a channel spends its setup cost once and rejects unaffordable placement", () => {
  const initial = startLevel();
  const setupCost = initial.level.difficulty.irrigationSetupCost;
  const placed = applyPlayerAction(initial, {
    type: "IRRIGATE",
    tileId: "tile-2-2",
  });

  assert.equal(placed.water.available, initial.water.available - setupCost);
  assert.equal(placed.tiles.find((tile) => tile.id === "tile-2-2").terrain, "irrigation-channel");

  const repeated = applyPlayerAction(placed, {
    type: "IRRIGATE",
    tileId: "tile-2-2",
  });
  assert.equal(repeated.water.available, placed.water.available);

  for (const available of [setupCost - 0.01, 0]) {
    const shortOnWater = {
      ...initial,
      water: { ...initial.water, available },
    };
    const rejected = applyPlayerAction(shortOnWater, {
      type: "IRRIGATE",
      tileId: "tile-2-1",
    });

    assert.equal(rejected.water.available, available);
    assert.equal(rejected.tiles.find((tile) => tile.id === "tile-2-1").irrigation, null);
    assert.match(rejected.feedback.message, /Not enough water/);
    assert.match(rejected.feedback.message, new RegExp(`${setupCost.toFixed(1)} water`));
  }
});

test("exact affordability spends water to zero without allowing a negative balance", () => {
  const state = startLevel();
  const setupCost = state.level.difficulty.irrigationSetupCost;
  const exactlyAffordable = {
    ...state,
    water: { ...state.water, available: setupCost },
  };
  const placed = applyPlayerAction(exactlyAffordable, {
    type: "IRRIGATE",
    tileId: "tile-2-1",
  });
  const rejected = applyPlayerAction(placed, {
    type: "IRRIGATE",
    tileId: "tile-2-2",
  });

  assert.equal(placed.water.available, 0);
  assert.equal(rejected.water.available, 0);
  assert.ok(rejected.water.available >= 0);
});

test("irrigation upkeep and a fully irrigated crop consume their defined cycle costs", () => {
  let state = startLevel();
  const setupCost = state.level.difficulty.irrigationSetupCost;
  state = applyPlayerAction(state, { type: "IRRIGATE", tileId: "tile-1-1" });
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-2-1" });
  state = simulate(state, 3000);

  const expectedWater = state.level.startingWater
    - setupCost
    - state.level.difficulty.channelWaterPerSecond * 3
    - 0.5;
  assert.ok(Math.abs(state.water.available - expectedWater) < 1e-8);
  assert.ok(state.water.available >= 0);
});

test("water is clamped at zero when channel upkeep and crop demand exceed the balance", () => {
  let state = startLevel();
  state = applyPlayerAction(state, { type: "IRRIGATE", tileId: "tile-1-1" });
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-2-1" });
  state = {
    ...state,
    water: { ...state.water, available: 0.01 },
  };
  state = advanceSimulation(state, 50);

  assert.equal(state.water.available, 0);
  assert.ok(state.water.available >= 0);
});

test("rendering repeatedly does not consume simulation water", () => {
  let state = startLevel();
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-2-1" });
  state = advanceSimulation(state, 50);
  const waterBeforeRendering = state.water.available;
  const context = new Proxy({}, {
    get: () => () => {},
    set: () => true,
  });
  const viewport = {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    pixelRatio: 1,
    backingWidth: 960,
    backingHeight: 540,
  };

  for (let frame = 0; frame < 100; frame += 1) {
    renderGame(context, state, viewport);
  }

  assert.equal(state.water.available, waterBeforeRendering);
});

test("zero water never becomes negative during continued simulation", () => {
  let state = startLevel();
  state = applyPlayerAction(state, { type: "PLANT", tileId: "tile-2-1" });
  state = {
    ...state,
    water: { ...state.water, available: 0 },
  };
  state = simulate(state, 2000);

  assert.equal(state.water.available, 0);
  assert.ok(state.water.available >= 0);
});
