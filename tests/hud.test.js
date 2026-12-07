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
    waterLabel: { textContent: "" },
    waterValue: createButton(),
    waterMeter: createButton(),
    waterMetric: createButton(),
    timerMetric: createButton(),
    timerValue: createButton(),
    geometryShift: createButton(),
    cropCount: createButton(),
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
    resetProgress: createButton(),
    resultsPanel: createButton(),
    resultsTitle: { textContent: "" },
    resultsMessage: { textContent: "" },
    resultsFinalScore: { textContent: "" },
    resultsBreakdown: { textContent: "" },
    resultsSummary: { textContent: "" },
    resultsRetry: createButton(),
    resultsNext: createButton(),
    resultsLevelSelect: createButton(),
    resultsMainMenu: createButton(),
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

  updateHud(baseState, "plant", "turnip", "single", elements, false, null);
  assert.equal(elements.resetProgress.hidden, false);

  for (const phase of Object.values(GAME_PHASE)) {
    updateHud({ ...state, phase }, "irrigate", "turnip", "single", elements, false, null);
    assert.equal(elements.waterValue.textContent, "12.3 / 40");
    assert.equal(elements.waterLabel.textContent, "Water");
    assert.equal(elements.waterMeter.getAttribute("aria-valuenow"), "12.3");
  }
  assert.equal(elements.levelOptions[0].disabled, false);
  assert.equal(elements.levelOptions[1].disabled, true);
  assert.equal(elements.resetProgress.hidden, true);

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
    water: {
      ...baseState.water,
      available: 5,
      capacity: CAMPAIGN_LEVELS[1].waterCapacity,
    },
  };

  updateHud(state, "harvest", "bean", "single", elements, false, null, null, true, true);

  assert.equal(elements.levelNumber.textContent, "02 / 04");
  assert.equal(elements.levelName.textContent, "Better Rows");
  assert.match(elements.levelObjective.textContent, /Harvest 61 points/);
  assert.match(elements.levelObjective.textContent, /Lower bed \(4,3\) 0\/1/);
  assert.equal(elements.scoreValue.textContent, "14 / 61");
  assert.equal(elements.scoreMeter.getAttribute("aria-valuenow"), "14");
  assert.equal(elements.waterValue.textContent, "5.0 / 36");
  assert.equal(elements.waterLabel.textContent, "Water · LOW");
  assert.equal(elements.levelSelect.value, "better-rows");
  assert.equal(elements.levelSelect.disabled, true);
  assert.match(elements.levelOptions[1].textContent, /Best 34/);
  assert.equal(elements.levelOptions[2].disabled, true);
  assert.equal(elements.timerMetric.hidden, false);
  assert.equal(elements.timerValue.textContent, "00:42");
  assert.equal(elements.timerValue.getAttribute("aria-label"), "00:42 remaining");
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

test("low water and urgent countdown have text and accessible status labels", () => {
  const baseState = createInitialGameState();
  const elements = createHudElements();
  const state = {
    ...baseState,
    phase: GAME_PHASE.PLAYING,
    levelIndex: 1,
    level: CAMPAIGN_LEVELS[1],
    water: { ...baseState.water, available: 5 },
    timer: { ...baseState.timer, remainingMs: 8500 },
  };

  updateHud(state, "plant", "turnip", "single", elements, false, null);

  assert.equal(elements.waterLabel.textContent, "Water · LOW");
  assert.match(elements.waterValue.getAttribute("aria-label"), /low/);
  assert.equal(elements.timerValue.textContent, "00:09 !");
  assert.equal(
    elements.timerValue.getAttribute("aria-label"),
    "00:09 remaining, urgent",
  );
  assert.equal(elements.cropCount.getAttribute("aria-label"), "0 crops planted, 0 ripe");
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

test("the results panel shows final score factors, harvest summary, and phase-appropriate actions", () => {
  const baseState = createInitialGameState();
  const elements = createHudElements();
  const state = {
    ...baseState,
    phase: GAME_PHASE.LEVEL_LOST,
    score: 16,
    water: { ...baseState.water, available: 5 },
    timer: { ...baseState.timer, remainingMs: 0 },
    harvestedCrops: { turnip: 1, bean: 1 },
    outcome: {
      kind: "lost",
      reason: "time",
      score: 18,
      scoreBreakdown: {
        harvestYield: 16,
        objectiveBonus: 0,
        waterEfficiencyBonus: 2,
        timeBonus: 0,
        total: 18,
      },
      harvestedCrops: { turnip: 1, bean: 1 },
      waterRemaining: 5,
      waterUsed: 35,
      timeRemainingMs: 0,
    },
  };

  updateHud(state, "plant", "turnip", "single", elements, false, null);

  assert.equal(elements.resultsPanel.hidden, false);
  assert.equal(elements.resultsTitle.textContent, "Season ended");
  assert.match(elements.resultsMessage.textContent, /countdown expired/);
  assert.equal(elements.resultsFinalScore.textContent, "Final score: 18");
  assert.equal(
    elements.resultsBreakdown.textContent,
    "Harvest yield 16 + objective 0 + water efficiency 2 + time 0",
  );
  assert.match(elements.resultsSummary.textContent, /Turnip 1 · Bean 1 · Melon 0/);
  assert.match(elements.resultsSummary.textContent, /Water used: 35\.0 \/ 40/);
  assert.equal(elements.resultsRetry.textContent, "Retry level");
  assert.equal(elements.resultsNext.hidden, true);
  assert.equal(elements.resultsLevelSelect.hidden, false);
  assert.equal(elements.resultsMainMenu.hidden, false);

  const finalLevelWin = {
    ...state,
    phase: GAME_PHASE.LEVEL_WON,
    levelIndex: CAMPAIGN_LEVELS.length - 1,
    level: CAMPAIGN_LEVELS[CAMPAIGN_LEVELS.length - 1],
    outcome: { ...state.outcome, kind: "won" },
  };
  updateHud(finalLevelWin, "plant", "turnip", "single", elements, false, null);
  assert.equal(elements.resultsNext.hidden, false);
  assert.equal(elements.resultsNext.textContent, "Finish campaign");

  updateHud({
    ...finalLevelWin,
    phase: GAME_PHASE.CAMPAIGN_COMPLETE,
    outcome: { ...finalLevelWin.outcome, kind: "campaign-complete" },
  }, "plant", "turnip", "single", elements, false, null);
  assert.equal(elements.resultsNext.hidden, true);
  assert.equal(elements.resultsRetry.textContent, "Replay campaign");
  assert.match(elements.resultsMessage.textContent, /all four seasons/);
});
