import assert from "node:assert/strict";
import test from "node:test";
import { CAMPAIGN_LEVELS } from "../src/levels/campaign.js";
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
    style: { setProperty() {} },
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
  const levelOptions = CAMPAIGN_LEVELS.map(() => ({
    value: "",
    disabled: false,
    textContent: "",
  }));
  const levelSelect = { value: "", disabled: false };
  const irrigationPatternButtons = ["single", "route"].map((irrigationPattern) => (
    createButton({ irrigationPattern })
  ));
  const crops = Object.keys(CROP_DEFINITIONS).map((crop) => createButton(
    { crop },
    {
      ".crop-name": { textContent: "" },
      ".crop-details": { textContent: "" },
      ".crop-swatch": { style: { setProperty() {} } },
      ".key-hint": { textContent: "" },
    },
  ));
  return {
    status: { textContent: "" },
    instructions: { textContent: "" },
    levelNumber: { textContent: "" },
    levelName: { textContent: "" },
    levelObjective: { textContent: "" },
    levelSelect,
    levelOptions,
    scoreValue: { textContent: "" },
    scoreMeter: createButton(),
    waterValue: { textContent: "" },
    waterMeter: createButton(),
    waterMetric: createButton(),
    timerMetric: createButton(),
    timerValue: { textContent: "" },
    geometryShift: createButton(),
    cropCount: { textContent: "" },
    selectedCrop: { textContent: "" },
    selectedTool: { textContent: "" },
    irrigationCost: { textContent: "" },
    irrigationPreview: { textContent: "" },
    irrigationPatterns: {
      hidden: true,
      querySelectorAll: () => irrigationPatternButtons,
    },
    irrigationPatternButtons,
    primary: createButton(),
    pause: createButton(),
    restart: createButton(),
    sound: createButton(),
    tutorialReplay: createButton(),
    debug: createButton(),
    tools: ["plant", "irrigate", "harvest", "remove"].map((tool) => createButton({ tool })),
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
    updateHud({ ...state, phase }, "irrigate", "turnip", "single", elements, false, null);
    assert.equal(elements.waterValue.textContent, "12.3 / 40");
    assert.equal(elements.waterMeter.getAttribute("aria-valuenow"), "12.3");
  }
  assert.equal(elements.levelOptions[0].disabled, false);
  assert.equal(elements.levelOptions[1].disabled, true);

  updateHud(
    { ...state, phase: GAME_PHASE.PLAYING },
    "irrigate",
    "turnip",
    "route",
    elements,
    false,
    { message: "Route: 2 channel tiles · 4.0 water." },
  );
  assert.equal(elements.irrigationCost.textContent, "2 water · 0.1/s upkeep");
  assert.match(elements.tools[1].getAttribute("aria-label"), /Costs 2 water to place/);
  assert.match(elements.tools[1].getAttribute("aria-label"), /0\.1 water per second/);
  assert.equal(elements.irrigationPatterns.hidden, false);
  assert.equal(elements.irrigationPatternButtons[1].getAttribute("aria-pressed"), "true");
  assert.equal(elements.irrigationPreview.textContent, "Route: 2 channel tiles · 4.0 water.");
});

test("level, crop, score, timer, selection, and sound indicators follow game state", () => {
  const baseState = createInitialGameState();
  const elements = createHudElements();
  const tiles = baseState.tiles.map((tile, index) => (
    index < 3
      ? {
        ...tile,
        crop: {
          type: "turnip",
          growthMs: index === 2 ? 3000 : 500,
          droughtMs: 0,
          status: index === 2 ? "mature" : "growing",
          waterStatus: "irrigated",
        },
      }
      : tile
  ));
  const state = {
    ...baseState,
    phase: GAME_PHASE.PLAYING,
    levelIndex: 1,
    level: CAMPAIGN_LEVELS[1],
    campaignProgress: {
      unlockedLevelIndex: 1,
      bestScores: { "first-furrow": 20, "better-rows": 34 },
    },
    tiles,
    score: 14,
    timer: { ...baseState.timer, remainingMs: 42000 },
    water: { ...baseState.water, available: 5 },
  };

  updateHud(state, "harvest", "bean", "single", elements, false, null, null, true, true);

  assert.equal(elements.levelNumber.textContent, "02 / 04");
  assert.equal(elements.levelName.textContent, "Better Rows");
  assert.match(elements.levelObjective.textContent, /Harvest crops worth 30 points/);
  assert.equal(elements.scoreValue.textContent, "14 / 30");
  assert.equal(elements.scoreMeter.getAttribute("aria-valuenow"), "14");
  assert.equal(elements.waterValue.textContent, "5.0 / 24");
  assert.equal(elements.levelSelect.value, "better-rows");
  assert.equal(elements.levelSelect.disabled, true);
  assert.match(elements.levelOptions[1].textContent, /Best 34/);
  assert.equal(elements.levelOptions[2].disabled, true);
  assert.equal(elements.timerMetric.hidden, false);
  assert.equal(elements.timerValue.textContent, "00:42");
  assert.equal(elements.geometryShift.hidden, false);
  assert.equal(elements.geometryShift.textContent, "Gate · 00:15");
  assert.match(elements.geometryShift.getAttribute("aria-label"), /Center gate shifts in 00:15/);
  assert.equal(elements.cropCount.textContent, "3 planted · 1 ripe");
  assert.equal(elements.selectedCrop.textContent, "Bean");
  assert.equal(elements.crops[1].querySelector(".key-hint").textContent, "6");
  assert.match(elements.crops[1].getAttribute("aria-label"), /Shortcut 6/);
  assert.equal(elements.selectedTool.textContent, "Harvest");
  assert.equal(elements.sound.textContent, "Sound on");
  assert.equal(elements.sound.getAttribute("aria-pressed"), "true");
  assert.equal(elements.sound.disabled, false);

  updateHud(state, "harvest", "bean", "single", elements, false, null, null, false, false);
  assert.equal(elements.sound.disabled, true);
  assert.equal(elements.sound.textContent, "Sound unavailable");
  updateHud(
    { ...state, level: { ...state.level, timer: { enabled: false, durationMs: 0 } } },
    "harvest",
    "bean",
    "single",
    elements,
    false,
    null,
  );
  assert.equal(elements.timerMetric.hidden, true);
});

test("Level 2 HUD telegraphs the next gate and explains the warning state", () => {
  const baseState = createInitialGameState();
  const elements = createHudElements();
  const state = {
    ...baseState,
    phase: GAME_PHASE.PLAYING,
    levelIndex: 1,
    level: CAMPAIGN_LEVELS[1],
    campaignProgress: {
      unlockedLevelIndex: 1,
      bestScores: {},
    },
    geometry: {
      ...baseState.geometry,
      elapsedMs: CAMPAIGN_LEVELS[1].geometryShift.intervalMs - 3000,
    },
  };

  updateHud(state, "plant", "turnip", "single", elements, false, null);

  assert.equal(elements.geometryShift.hidden, false);
  assert.equal(elements.geometryShift.textContent, "Shift · 00:03");
  assert.equal(elements.timerMetric.dataset.shiftWarning, "true");
  assert.match(elements.instructions.textContent, /Center gate shifts in 00:03/);
  assert.match(elements.instructions.textContent, /crops stay safe/);
});

test("Level 3 shows its complete crop mix and live harvest counts before play", () => {
  const baseState = createInitialGameState();
  const elements = createHudElements();
  const state = {
    ...baseState,
    levelIndex: 2,
    level: CAMPAIGN_LEVELS[2],
    campaignProgress: {
      unlockedLevelIndex: 2,
      bestScores: {},
    },
    harvestedCrops: { turnip: 1 },
    score: 8,
  };

  updateHud(state, "plant", "turnip", "single", elements, false, null);

  assert.equal(elements.levelName.textContent, "Water's Edge");
  assert.equal(elements.levelSelect.disabled, false);
  assert.equal(elements.levelSelect.value, "waters-edge");
  assert.equal(elements.timerMetric.hidden, true);
  assert.equal(elements.scoreValue.textContent, "8 / 52");
  assert.match(elements.levelObjective.textContent, /1 Turnip, 1 Bean, and 1 Melon/);
  assert.match(
    elements.levelObjective.textContent,
    /Harvest mix: Turnip 1\/1 · Bean 0\/1 · Melon 0\/1/,
  );
});
