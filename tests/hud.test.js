import assert from "node:assert/strict";
import test from "node:test";
import { CROP_DEFINITIONS } from "../src/levels/crops.js";
import { createInitialGameState, GAME_PHASE } from "../src/state/game-state.js";
import { updateHud } from "../src/ui/hud.js";

function createButton(dataset = {}, children = {}) {
  const attributes = new Map();
  return {
    dataset,
    disabled: false,
    hidden: false,
    textContent: "",
    title: "",
    setAttribute(name, value) {
      attributes.set(name, value);
    },
    getAttribute(name) {
      return attributes.get(name);
    },
    querySelector(selector) {
      return children[selector];
    },
  };
}

function createHudElements() {
  const crops = Object.keys(CROP_DEFINITIONS).map((crop) => createButton(
    { crop },
    {
      ".crop-name": { textContent: "" },
      ".crop-details": { textContent: "" },
      ".crop-swatch": { style: { setProperty() {} } },
    },
  ));
  return {
    status: { textContent: "" },
    instructions: { textContent: "" },
    irrigationCost: { textContent: "" },
    primary: createButton(),
    pause: createButton(),
    restart: createButton(),
    debug: createButton(),
    tools: ["plant", "irrigate", "harvest"].map((tool) => createButton({ tool })),
    crops,
  };
}

test("water balance remains visible in every HUD phase and channel costs are shown", () => {
  const baseState = createInitialGameState();
  const elements = createHudElements();
  const state = {
    ...baseState,
    water: { ...baseState.water, available: 12.3 },
  };

  for (const phase of Object.values(GAME_PHASE)) {
    updateHud({ ...state, phase }, "irrigate", "turnip", elements, false);
    assert.match(elements.status.textContent, /Water 12\.3\/20$/);
  }

  assert.equal(elements.irrigationCost.textContent, "2 water · 0.1/s upkeep");
  assert.match(elements.tools[1].getAttribute("aria-label"), /Costs 2 water to place/);
  assert.match(elements.tools[1].getAttribute("aria-label"), /0\.1 water per second/);
});
