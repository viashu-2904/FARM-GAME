import { getTileAtPointer, createTileAction } from "./src/input/controls.js";
import { renderGame } from "./src/rendering/canvas-renderer.js";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "./src/rendering/board-layout.js";
import { fitCanvasToViewport } from "./src/rendering/fit-canvas.js";
import { CAMPAIGN_LEVELS } from "./src/levels/campaign.js";
import {
  advanceSimulation,
  applyPlayerAction,
  getCropPlacementError,
  getCropStatusMessage,
  getIrrigationPlacementPlan,
} from "./src/simulation/rules.js";
import { isCropConnectedToWater } from "./src/simulation/placement.js";
import {
  CROP_DEFINITIONS,
  DEFAULT_CROP_ID,
  getCropVisualStage,
  isCropAvailable,
} from "./src/levels/crops.js";
import { createInitialGameState, GAME_PHASE, transitionGameState } from "./src/state/game-state.js";
import { createAnimationLoop } from "./src/runtime/animation-loop.js";
import { isDebugModeAvailable } from "./src/runtime/debug-mode.js";
import { updateHud } from "./src/ui/hud.js";
import {
  loadCampaignProgress,
  saveCampaignProgress,
} from "./src/persistence/campaign-progress.js";
import {
  isSoundAvailable,
  playSound,
  setSoundEnabled,
} from "./src/audio/audio.js";
import {
  advanceLevelOneTutorial,
  beginLevelOneTutorial,
  createLevelOneTutorial,
  hideLevelOneTutorial,
  LEVEL_ONE_TUTORIAL_STEPS,
  resetLevelOneTutorial,
} from "./src/tutorial/level-one-tutorial.js";

const LEVEL_ONE_ID = "first-furrow";

const FIXED_STEP_MS = 50;
const MAX_PIXEL_RATIO = 3;
const canvas = document.querySelector("#game-canvas");
const context = canvas?.getContext("2d");
const elements = {
  status: document.querySelector("#game-status"),
  instructions: document.querySelector("#game-instructions"),
  announcement: document.querySelector("#game-announcement"),
  levelNumber: document.querySelector("#level-number"),
  levelName: document.querySelector("#level-name"),
  levelObjective: document.querySelector("#level-objective"),
  levelSelect: document.querySelector("#level-select"),
  levelOptions: [...document.querySelectorAll("#level-select option")],
  scoreValue: document.querySelector("#score-value"),
  scoreMeter: document.querySelector("#score-meter"),
  waterLabel: document.querySelector("#water-label"),
  waterValue: document.querySelector("#water-value"),
  waterMeter: document.querySelector("#water-meter"),
  waterMetric: document.querySelector("#water-value")?.parentElement,
  timerMetric: document.querySelector("#timer-metric"),
  timerValue: document.querySelector("#timer-value"),
  geometryShift: document.querySelector("#geometry-shift-value"),
  cropCount: document.querySelector("#crop-count"),
  selectedCrop: document.querySelector("#selected-crop"),
  selectedTool: document.querySelector("#selected-tool"),
  irrigationCost: document.querySelector("#irrigation-cost"),
  primary: document.querySelector("#primary-control"),
  pause: document.querySelector("#pause-control"),
  restart: document.querySelector("#restart-control"),
  sound: document.querySelector("#sound-control"),
  help: document.querySelector("#help-control"),
  helpDialog: document.querySelector("#help-dialog"),
  helpClose: document.querySelector("#help-close"),
  tutorialReplay: document.querySelector("#tutorial-replay"),
  tutorialPanel: document.querySelector("#tutorial-panel"),
  tutorialProgress: document.querySelector("#tutorial-progress"),
  tutorialTitle: document.querySelector("#tutorial-title"),
  tutorialInstructions: document.querySelector("#tutorial-instructions"),
  tutorialClose: document.querySelector("#tutorial-close"),
  restartDialog: document.querySelector("#restart-dialog"),
  restartCancel: document.querySelector("#restart-cancel"),
  restartConfirm: document.querySelector("#restart-confirm"),
  resetProgress: document.querySelector("#reset-progress-control"),
  resetProgressDialog: document.querySelector("#reset-progress-dialog"),
  resetProgressCancel: document.querySelector("#reset-progress-cancel"),
  resetProgressConfirm: document.querySelector("#reset-progress-confirm"),
  resultsPanel: document.querySelector("#results-panel"),
  resultsTitle: document.querySelector("#results-title"),
  resultsMessage: document.querySelector("#results-message"),
  resultsFinalScore: document.querySelector("#results-final-score"),
  resultsBreakdown: document.querySelector("#results-breakdown"),
  resultsSummary: document.querySelector("#results-summary"),
  resultsRetry: document.querySelector("#results-retry"),
  resultsNext: document.querySelector("#results-next"),
  resultsLevelSelect: document.querySelector("#results-level-select"),
  resultsMainMenu: document.querySelector("#results-main-menu"),
  debug: document.querySelector("#debug-control"),
  tools: [...document.querySelectorAll("[data-tool]")],
  irrigationPatterns: document.querySelector("#irrigation-pattern-controls"),
  irrigationPatternButtons: [...document.querySelectorAll("[data-irrigation-pattern]")],
  irrigationPreview: document.querySelector("#irrigation-preview"),
  crops: [...document.querySelectorAll("[data-crop]")],
};
const debugModeAvailable = isDebugModeAvailable(window.location);

if (
  !canvas
  || !context
  || Object.values(elements).some((element) => element === null)
  || !elements.tools.some((button) => button.dataset.tool === "irrigate")
  || elements.levelOptions.length !== CAMPAIGN_LEVELS.length
  || elements.irrigationPatternButtons.length !== 2
  || elements.crops.length !== Object.keys(CROP_DEFINITIONS).length
  || elements.crops.some((button) => (
    !button.querySelector(".crop-name")
    || !button.querySelector(".crop-details")
    || !button.querySelector(".crop-swatch")
    || !button.querySelector(".key-hint")
  ))
  || !elements.tutorialPanel
  || !elements.tutorialProgress
  || !elements.tutorialTitle
  || !elements.tutorialInstructions
  || !elements.tutorialClose
) {
  throw new Error("Farm Tactician requires its Canvas and application controls.");
}

elements.debug.hidden = !debugModeAvailable;
const eventController = new AbortController();
const resizeObserver = new ResizeObserver(resizeCanvas);
const reducedMotionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
const storedProgress = loadCampaignProgress();
let state = createInitialGameState(storedProgress.progress);
let selectedTool = "plant";
let irrigationPattern = "single";
let selectedCropId = DEFAULT_CROP_ID;
let viewport = null;
let placementPreview = null;
let previewTileId = null;
let keyboardCursor = { row: 2, column: 1 };
let keyboardCursorActive = false;
let accumulator = 0;
let lastHudSignature = "";
let lastAnnouncement = "";
let debugOverlay = false;
let soundEnabled = false;
let reducedMotion = reducedMotionPreference.matches;
let harvestEffect = null;
const soundAvailable = isSoundAvailable();
let systemMessage = "";
let persistenceMessage = storedProgress.error || "";
let tutorialState = createLevelOneTutorial();

function announceStatus(message) {
  if (!message || message === lastAnnouncement) {
    return;
  }
  lastAnnouncement = message;
  elements.announcement.textContent = message;
}

function describeTileForScreenReader(tile) {
  const terrainLabels = {
    soil: "soil",
    "fertile-soil": "fertile soil",
    dry: "dry ground",
    "water-source": "water source",
    "irrigation-channel": "irrigation channel",
    boundary: "boundary",
    obstacle: "obstacle",
  };
  const details = [terrainLabels[tile.terrain] || tile.terrain];
  if (tile.crop !== null) {
    const crop = CROP_DEFINITIONS[tile.crop.type];
    const waterStatus = {
      waiting: "waiting for water",
      irrigated: "receiving irrigation",
      "insufficient-water": "water is low, using stored moisture",
      "stored-moisture": "using stored moisture",
      mature: "fully grown",
      withered: "failed from drought",
    };
    details.push(`${crop.name}, ${tile.crop.status}, ${waterStatus[tile.crop.waterStatus]}`);
  }
  if (tile.irrigation !== null) {
    details.push(tile.geometryBlocked
      ? "blocked by the shifting gate"
      : tile.irrigation.connected ? "connected to water" : "not connected to water");
  }
  return `Selected row ${tile.row + 1}, column ${tile.column + 1}: ${details.join(", ")}.`;
}

function renderTutorial() {
  const isVisible = tutorialState.visible
    && state.level.id === LEVEL_ONE_ID
    && [GAME_PHASE.PLAYING, GAME_PHASE.PAUSED].includes(state.phase);
  elements.tutorialPanel.hidden = !isVisible;
  if (!isVisible) {
    return;
  }

  if (tutorialState.completed) {
    elements.tutorialProgress.textContent = "LESSON COMPLETE";
    elements.tutorialTitle.textContent = "You’re ready to farm";
    elements.tutorialInstructions.textContent = "You planted, connected water, grew, and harvested a crop. Close this guide to continue.";
    return;
  }

  const step = LEVEL_ONE_TUTORIAL_STEPS[tutorialState.stepIndex];
  if (!step) {
    throw new RangeError(`Unknown Level 1 tutorial step: ${tutorialState.stepIndex}`);
  }
  elements.tutorialProgress.textContent = `STEP ${tutorialState.stepIndex + 1} OF ${LEVEL_ONE_TUTORIAL_STEPS.length}`;
  elements.tutorialTitle.textContent = step.title;
  elements.tutorialInstructions.textContent = step.instructions;
}

function recordTutorialEvent(event) {
  const nextTutorialState = advanceLevelOneTutorial(tutorialState, event);
  if (nextTutorialState === tutorialState) {
    return;
  }
  tutorialState = nextTutorialState;
  renderTutorial();
  refreshHud();
}

function refreshHud() {
  placementPreview = getPlacementPreview();
  const previewTile = previewTileId === null
    ? null
    : state.tiles.find((tile) => tile.id === previewTileId);
  const cropStatusMessage = previewTile?.crop
    ? getCropStatusMessage(state, previewTile)
    : null;
  const plantedCount = state.tiles.filter((tile) => tile.crop !== null).length;
  const matureCount = state.tiles.filter((tile) => tile.crop?.status === "mature").length;
  const shiftRemainingSeconds = state.level.geometryShift === null
    ? 0
    : Math.ceil(
      (state.level.geometryShift.intervalMs - state.geometry.elapsedMs) / 1000,
    );
  const signature = [
    state.phase,
    state.levelIndex,
    state.campaignProgress.unlockedLevelIndex,
    Object.entries(state.campaignProgress.bestScores)
      .sort(([firstLevel], [secondLevel]) => firstLevel.localeCompare(secondLevel))
      .map(([levelId, score]) => `${levelId}:${score}`)
      .join(","),
    state.score,
    Math.ceil(state.timer.remainingMs / 1000),
    state.water.available.toFixed(1),
    state.seeds.available,
    state.feedback?.message || "",
    selectedTool,
    irrigationPattern,
    selectedCropId,
    debugOverlay,
    placementPreview?.valid,
    placementPreview?.tileIds?.join(",") || "",
    placementPreview?.message || "",
    cropStatusMessage || "",
    plantedCount,
    matureCount,
    state.geometry.phaseIndex,
    shiftRemainingSeconds,
    soundEnabled,
    systemMessage,
    persistenceMessage,
    tutorialState.stepIndex,
    tutorialState.visible,
    tutorialState.active,
    tutorialState.completed,
  ].join("|");
  if (signature === lastHudSignature) {
    return;
  }

  lastHudSignature = signature;
  updateHud(
    state,
    selectedTool,
    selectedCropId,
    irrigationPattern,
    elements,
    debugOverlay,
    selectedTool === "irrigate" ? placementPreview : null,
    cropStatusMessage,
    soundEnabled,
    soundAvailable,
    [systemMessage, persistenceMessage].filter(Boolean).join(" "),
  );
  renderTutorial();
  if (keyboardCursorActive && state.phase === GAME_PHASE.PLAYING) {
    const cursorTile = state.tiles.find((tile) => tile.id === previewTileId);
    if (cursorTile !== undefined) {
      announceStatus(describeTileForScreenReader(cursorTile));
    }
  }
}

function setGameState(nextState, { resetInput = false } = {}) {
  if (nextState === state) {
    return;
  }

  playSimulationCues(state, nextState);
  const phaseChanged = state.phase !== nextState.phase;
  const levelChanged = state.levelIndex !== nextState.levelIndex;
  const resultPhases = [
    GAME_PHASE.LEVEL_WON,
    GAME_PHASE.LEVEL_LOST,
    GAME_PHASE.CAMPAIGN_COMPLETE,
  ];
  const focusResults = phaseChanged && resultPhases.includes(nextState.phase);
  const tutorialCropBefore = tutorialState.active
    && tutorialState.stepIndex === 4
    && state.level.id === LEVEL_ONE_ID
    ? state.tiles.find((tile) => tile.id === tutorialState.plantedTileId)?.crop
    : null;
  const tutorialCropAfter = tutorialCropBefore
    ? nextState.tiles.find((tile) => tile.id === tutorialState.plantedTileId)?.crop
    : null;
  const tutorialCropMatured = tutorialCropBefore?.status !== "mature"
    && tutorialCropAfter?.status === "mature";
  if (phaseChanged) {
    const phaseMessages = {
      [GAME_PHASE.MENU]: "Main menu. Choose an unlocked level, then start the season.",
      [GAME_PHASE.PLAYING]: levelChanged
        ? `${nextState.level.name} started. ${nextState.level.objective.description}`
        : resetInput
          ? `${nextState.level.name} restarted. ${nextState.level.objective.description}`
          : state.phase === GAME_PHASE.PAUSED
            ? "Season resumed."
            : `${nextState.level.name} started. ${nextState.level.objective.description}`,
      [GAME_PHASE.PAUSED]: "Season paused. The timer, crops, and geometry are frozen.",
      [GAME_PHASE.LEVEL_WON]: `Level won. Final score ${nextState.outcome?.score ?? nextState.score}. Results are ready.`,
      [GAME_PHASE.LEVEL_LOST]: `Level lost. ${nextState.outcome?.reason === "time" ? "The countdown expired." : "The objective could not be completed."} Results are ready.`,
      [GAME_PHASE.CAMPAIGN_COMPLETE]: "Campaign complete. All levels are finished.",
    };
    announceStatus(phaseMessages[nextState.phase]);
  } else if (levelChanged) {
    announceStatus(`${nextState.level.name} selected. ${nextState.level.objective.description}`);
  }
  const newlyMatured = nextState.tiles.find((tile, index) => (
    state.tiles[index]?.crop?.status !== "mature"
    && tile.crop?.status === "mature"
  ));
  const newlyWithered = nextState.tiles.find((tile, index) => (
    state.tiles[index]?.crop?.status !== "withered"
    && tile.crop?.status === "withered"
  ));
  if (newlyMatured !== undefined) {
    const definition = CROP_DEFINITIONS[newlyMatured.crop.type];
    announceStatus(`${definition.name} is ripe at row ${newlyMatured.row + 1}, column ${newlyMatured.column + 1}.`);
  } else if (newlyWithered !== undefined) {
    const definition = CROP_DEFINITIONS[newlyWithered.crop.type];
    announceStatus(`${definition.name} withered at row ${newlyWithered.row + 1}, column ${newlyWithered.column + 1}.`);
  }
  const shift = state.level.geometryShift;
  if (
    shift !== null
    && state.phase === GAME_PHASE.PLAYING
    && nextState.phase === GAME_PHASE.PLAYING
    && shift.intervalMs - state.geometry.elapsedMs > shift.warningMs
    && shift.intervalMs - nextState.geometry.elapsedMs <= shift.warningMs
  ) {
    const nextPhase = shift.phases[(state.geometry.phaseIndex + 1) % shift.phases.length];
    announceStatus(`${nextPhase.name} gate shifts in ${Math.ceil(shift.warningMs / 1000)} seconds. Move irrigation if needed.`);
  }
  const previousWaterRatio = state.water.available / Math.max(1, state.water.capacity);
  const nextWaterRatio = nextState.water.available / Math.max(1, nextState.water.capacity);
  if (previousWaterRatio > 0.25 && nextWaterRatio <= 0.25) {
    announceStatus("Water is low. Check the remaining budget before placing more channels.");
  }
  if (
    state.phase === GAME_PHASE.PLAYING
    && nextState.phase === GAME_PHASE.PLAYING
    && state.level.timer.enabled
    && state.timer.remainingMs > 10000
    && nextState.timer.remainingMs <= 10000
  ) {
    announceStatus("Ten seconds remain.");
  }
  if (nextState.campaignProgress !== state.campaignProgress) {
    try {
      saveCampaignProgress(nextState.campaignProgress);
      persistenceMessage = "";
    } catch (error) {
      persistenceMessage = `Campaign progress could not be saved: ${error.message}`;
    }
  }
  state = nextState;
  if (levelChanged || resetInput) {
    resetRunInput();
  }
  if (resetInput && !phaseChanged && !levelChanged) {
    announceStatus(`${nextState.level.name} restarted. ${nextState.level.objective.description}`);
  }
  if (levelChanged && !isCropAvailable(selectedCropId, state.level.id)) {
    selectedCropId = DEFAULT_CROP_ID;
  }
  if (
    state.phase === GAME_PHASE.PLAYING
    && phaseChanged
    && selectedCropId !== null
    && previewTileId === null
  ) {
    previewTileId = `tile-${keyboardCursor.row}-${keyboardCursor.column}`;
  }
  if (phaseChanged) {
    accumulator = 0;
  }
  if (tutorialCropMatured) {
    recordTutorialEvent({
      type: "CROP_MATURED",
      tileId: tutorialState.plantedTileId,
    });
  }
  refreshHud();
  if (focusResults) {
    elements.resultsTitle.focus({ preventScroll: true });
  }
}

function resetRunInput() {
  tutorialState = createLevelOneTutorial();
  harvestEffect = null;
  lastAnnouncement = "";
  selectedTool = "plant";
  irrigationPattern = "single";
  selectedCropId = isCropAvailable(DEFAULT_CROP_ID, state.level.id)
    ? DEFAULT_CROP_ID
    : null;
  previewTileId = null;
  keyboardCursor = {
    row: Math.min(2, state.level.rows - 1),
    column: Math.min(1, state.level.columns - 1),
  };
  keyboardCursorActive = false;
}

function playSimulationCues(previousState, nextState) {
  if (!soundEnabled) {
    return;
  }

  let cue = null;
  for (const tile of nextState.tiles) {
    if (tile.crop === null) {
      continue;
    }
    const previousTile = previousState.tiles.find((candidate) => candidate.id === tile.id);
    if (previousTile?.crop === null || previousTile?.crop === undefined) {
      continue;
    }
    if (previousTile.crop.status !== "mature" && tile.crop.status === "mature") {
      cue = "mature";
      break;
    }
    if (
      previousTile.crop.status !== "mature"
      && previousTile.crop.status !== "withered"
      && tile.crop.status !== "withered"
      && getCropVisualStage(
        CROP_DEFINITIONS[tile.crop.type],
        previousTile.crop.growthMs,
      ).name !== getCropVisualStage(
        CROP_DEFINITIONS[tile.crop.type],
        tile.crop.growthMs,
      ).name
    ) {
      cue = "grow";
      break;
    }
  }

  if (
    previousState.phase === GAME_PHASE.PLAYING
    && nextState.phase === GAME_PHASE.PLAYING
    && previousState.level.geometryShift !== null
    && nextState.level.geometryShift !== null
  ) {
    const schedule = previousState.level.geometryShift;
    const beforeShift = schedule.intervalMs - previousState.geometry.elapsedMs;
    const afterShift = schedule.intervalMs - nextState.geometry.elapsedMs;
    if (beforeShift > schedule.warningMs && afterShift <= schedule.warningMs) {
      cue = "warning";
    }
  }
  if (nextState.phase === GAME_PHASE.LEVEL_WON) {
    cue = "win";
  } else if (nextState.phase === GAME_PHASE.LEVEL_LOST) {
    cue = "loss";
  }
  if (cue !== null) {
    playSound(cue);
  }
}

function startLevelOneTutorial({ reset = false } = {}) {
  if (state.level.id !== LEVEL_ONE_ID) {
    return;
  }
  tutorialState = reset
    ? resetLevelOneTutorial()
    : beginLevelOneTutorial(tutorialState);
  if (tutorialState.stepIndex === 0) {
    selectedCropId = null;
  }
  renderTutorial();
  refreshHud();
}

function getPlacementPreview() {
  if (state.phase !== GAME_PHASE.PLAYING || previewTileId === null) {
    return null;
  }

  const tile = state.tiles.find((candidate) => candidate.id === previewTileId);
  if (!tile) {
    return null;
  }
  const cropId = selectedTool === "plant" ? selectedCropId : null;
  if (selectedTool === "irrigate") {
    const plan = getIrrigationPlacementPlan(state, tile.id, irrigationPattern);
    const tileIds = plan.tileIds.length > 0 ? plan.tileIds : [tile.id];
    const tileCount = plan.tileIds.length;
    const patternLabel = irrigationPattern === "route" ? "Route" : "Single tile";
    return {
      tileId: previewTileId,
      tileIds,
      cropId: null,
      valid: plan.error === null,
      keyboard: keyboardCursorActive,
      message: plan.error || `${patternLabel}: ${tileCount} channel tile${tileCount === 1 ? "" : "s"} · ${plan.waterCost.toFixed(1)} water · ${plan.connected ? "connected" : "not connected yet"}.`,
    };
  }

  const valid = cropId !== null
    ? getCropPlacementError(state, tile, cropId) === null
    : selectedTool === "remove"
      ? tile.irrigation !== null
      : null;
  return {
    tileId: previewTileId,
    tileIds: [previewTileId],
    cropId,
    valid,
    keyboard: keyboardCursorActive,
  };
}

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  if (bounds.width <= 0 || bounds.height <= 0) {
    return;
  }

  const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  const backingWidth = Math.round(bounds.width * pixelRatio);
  const backingHeight = Math.round(bounds.height * pixelRatio);

  if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
    canvas.width = backingWidth;
    canvas.height = backingHeight;
  }

  viewport = {
    ...fitCanvasToViewport(bounds.width, bounds.height, LOGICAL_WIDTH, LOGICAL_HEIGHT),
    pixelRatio,
    backingWidth,
    backingHeight,
  };
}

function renderFrame(timestamp, frameDelta) {
  if (state.phase === GAME_PHASE.PLAYING) {
    accumulator += frameDelta;
    while (accumulator >= FIXED_STEP_MS && state.phase === GAME_PHASE.PLAYING) {
      accumulator -= FIXED_STEP_MS;
      setGameState(advanceSimulation(state, FIXED_STEP_MS));
    }
  } else {
    accumulator = 0;
  }

  if (viewport) {
    renderGame(
      context,
      state,
      viewport,
      debugOverlay,
      placementPreview,
      timestamp,
      reducedMotion,
      harvestEffect,
    );
  }
}

const animationLoop = createAnimationLoop(renderFrame, {
  maxDeltaMs: 250,
});

function handleVisibilityChange() {
  accumulator = 0;
  animationLoop.resetClock();
  if (document.hidden) {
    animationLoop.stop();
  } else {
    animationLoop.start();
  }
}

function handlePageHide(event) {
  animationLoop.stop();
  accumulator = 0;
  if (!event.persisted) {
    cleanup();
  }
}

function handlePageShow(event) {
  if (event.persisted && !document.hidden) {
    animationLoop.start();
  }
}

function handlePrimaryControl(event) {
  const startingLevel = state.phase === GAME_PHASE.MENU;
  const eventByPhase = {
    [GAME_PHASE.MENU]: "START",
    [GAME_PHASE.PAUSED]: "RESUME",
    [GAME_PHASE.LEVEL_WON]: "ADVANCE",
    [GAME_PHASE.LEVEL_LOST]: "RETRY",
    [GAME_PHASE.CAMPAIGN_COMPLETE]: "RESTART",
  };
  const type = eventByPhase[state.phase];
  if (type) {
    const nextState = transitionGameState(state, { type });
    setGameState(nextState, {
      resetInput: ["RETRY", "RESTART"].includes(type),
    });
    if (
      nextState.phase === GAME_PHASE.PLAYING
      && nextState.level.id === LEVEL_ONE_ID
      && ["START", "RETRY", "RESTART"].includes(type)
    ) {
      startLevelOneTutorial({ reset: type !== "START" });
    }
    if (soundEnabled) {
      playSound("confirm");
    }
    if (startingLevel && event.detail === 0) {
      canvas.focus({ preventScroll: true });
    }
  }
}

function togglePause() {
  if (![GAME_PHASE.PLAYING, GAME_PHASE.PAUSED].includes(state.phase)) {
    return;
  }
  const type = state.phase === GAME_PHASE.PLAYING ? "PAUSE" : "RESUME";
  setGameState(transitionGameState(state, { type }));
  if (soundEnabled) {
    playSound(type === "PAUSE" ? "pause" : "resume");
  }
}

function openRestartDialog() {
  if (state.phase !== GAME_PHASE.MENU && !elements.restartDialog.open) {
    elements.restartDialog.showModal();
  }
}

function openResetProgressDialog() {
  if (state.phase === GAME_PHASE.MENU && !elements.resetProgressDialog.open) {
    elements.resetProgressDialog.showModal();
  }
}

function confirmRestart() {
  if (!elements.restartDialog.open) {
    return;
  }
  elements.restartDialog.close();
  const nextState = transitionGameState(state, { type: "RESTART" });
  setGameState(nextState, { resetInput: true });
  if (nextState.phase === GAME_PHASE.PLAYING && nextState.level.id === LEVEL_ONE_ID) {
    startLevelOneTutorial({ reset: true });
  }
  if (soundEnabled) {
    playSound("confirm");
  }
}

function confirmResetProgress() {
  if (!elements.resetProgressDialog.open) {
    return;
  }
  elements.resetProgressDialog.close();
  const previousState = state;
  const nextState = transitionGameState(state, { type: "RESET_PROGRESS" });
  systemMessage = "";
  setGameState(nextState, { resetInput: true });
  if (nextState !== previousState) {
    elements.primary.focus({ preventScroll: true });
  }
}

function retryResult() {
  const type = state.phase === GAME_PHASE.LEVEL_LOST ? "RETRY" : "RESTART";
  const nextState = transitionGameState(state, { type });
  setGameState(nextState, { resetInput: true });
  if (nextState.phase === GAME_PHASE.PLAYING && nextState.level.id === LEVEL_ONE_ID) {
    startLevelOneTutorial({ reset: true });
  }
  if (nextState.phase === GAME_PHASE.PLAYING) {
    canvas.focus({ preventScroll: true });
  }
}

function advanceFromResults() {
  const nextState = transitionGameState(state, { type: "ADVANCE" });
  setGameState(nextState, {
    resetInput: nextState.phase === GAME_PHASE.PLAYING,
  });
  if (nextState.phase === GAME_PHASE.PLAYING) {
    canvas.focus({ preventScroll: true });
  }
}

function returnToLevelSelect() {
  const previousState = state;
  const nextState = transitionGameState(state, {
    type: "SELECT_LEVEL",
    levelIndex: state.levelIndex,
  });
  setGameState(nextState, { resetInput: true });
  if (nextState !== previousState) {
    elements.levelSelect.focus({ preventScroll: true });
  }
}

function returnToMainMenu() {
  const previousState = state;
  const nextState = transitionGameState(state, { type: "MAIN_MENU" });
  setGameState(nextState, { resetInput: true });
  if (nextState !== previousState) {
    elements.primary.focus({ preventScroll: true });
  }
}

function closeDialogOnEscape(event) {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.close();
  }
}

function replayLevelOneTutorial() {
  if (state.level.id !== LEVEL_ONE_ID) {
    return;
  }
  elements.helpDialog.close();
  tutorialState = resetLevelOneTutorial();
  selectedCropId = null;
  selectedTool = "plant";
  previewTileId = state.phase === GAME_PHASE.PLAYING
    ? `tile-${keyboardCursor.row}-${keyboardCursor.column}`
    : null;
  renderTutorial();
  refreshHud();
}

elements.levelSelect.addEventListener("change", () => {
  const levelIndex = CAMPAIGN_LEVELS.findIndex(
    (level) => level.id === elements.levelSelect.value,
  );
  const nextState = transitionGameState(state, {
    type: "SELECT_LEVEL",
    levelIndex,
  });
  if (nextState === state) {
    systemMessage = "That level is locked or cannot be selected during this season.";
    refreshHud();
    return;
  }
  systemMessage = "";
  setGameState(nextState, { resetInput: true });
}, { signal: eventController.signal });

function handlePointerDown(event) {
  if (
    !event.isPrimary
    || event.button !== 0
    || state.phase !== GAME_PHASE.PLAYING
  ) {
    return;
  }
  if (event.pointerType === "touch") {
    event.preventDefault();
  }
  canvas.focus({ preventScroll: true });

  const tileId = getTileAtPointer(
    canvas,
    event.clientX,
    event.clientY,
    state.level,
    state.tiles,
  );
  previewTileId = tileId;
  keyboardCursorActive = false;
  if (tileId === null) {
    setGameState(transitionGameState(state, {
      type: "FEEDBACK",
      message: "That point is outside the farm grid.",
    }));
    return;
  }

  const tile = state.tiles.find((candidate) => candidate.id === tileId);
  keyboardCursor = { row: tile.row, column: tile.column };
  performSelectedAction(tileId);
}

function handlePointerMove(event) {
  if (state.phase !== GAME_PHASE.PLAYING) {
    return;
  }
  keyboardCursorActive = false;
  previewTileId = getTileAtPointer(
    canvas,
    event.clientX,
    event.clientY,
    state.level,
    state.tiles,
  );
  refreshHud();
}

function handlePointerLeave() {
  if (!keyboardCursorActive) {
    previewTileId = null;
    refreshHud();
  }
}

function handleCropSelection(cropId) {
  if (![GAME_PHASE.MENU, GAME_PHASE.PLAYING].includes(state.phase)) {
    return;
  }
  if (!isCropAvailable(cropId, state.level.id)) {
    if (state.phase === GAME_PHASE.PLAYING) {
      setGameState(transitionGameState(state, {
        type: "FEEDBACK",
        message: `${CROP_DEFINITIONS[cropId]?.name || "That crop"} is not available in this level.`,
      }));
    }
    return;
  }
  selectedCropId = selectedCropId === cropId ? null : cropId;
  if (soundEnabled) {
    playSound("select");
  }
  if (selectedCropId !== null) {
    selectedTool = "plant";
    if (state.phase === GAME_PHASE.PLAYING && previewTileId === null) {
      previewTileId = `tile-${keyboardCursor.row}-${keyboardCursor.column}`;
    }
  } else {
    previewTileId = null;
  }
  if (state.level.id === LEVEL_ONE_ID && selectedCropId !== null) {
    recordTutorialEvent({ type: "CROP_SELECTED", cropId: selectedCropId });
  }
  refreshHud();
}

function performSelectedAction(tileId) {
  const previousTile = state.tiles.find((tile) => tile.id === tileId);
  const action = previousTile?.crop?.status === "mature"
    ? { type: "HARVEST", tileId }
    : createTileAction(selectedTool, tileId, irrigationPattern);
  if (action === null) {
    return;
  }
  const previousState = state;
  const playerAction = action.type === "PLANT"
    ? { ...action, cropId: selectedCropId }
    : action;
  const nextState = applyPlayerAction(state, playerAction);
  const nextTile = nextState.tiles.find((tile) => tile.id === tileId);
  const planted = action.type === "PLANT"
    && previousTile?.crop === null
    && nextTile?.crop !== null
    && nextTile?.crop !== undefined;
  const irrigated = (
    action.type === "IRRIGATE" || action.type === "IRRIGATE_ROUTE"
  ) && nextState.water.available < previousState.water.available;
  const removed = action.type === "REMOVE_IRRIGATION"
    && previousTile?.irrigation !== null
    && nextTile?.irrigation === null;
  const harvested = action.type === "HARVEST"
    && previousTile?.crop !== null
    && nextTile?.crop === null;
  const harvestedForTutorial = action.type === "HARVEST"
    && previousTile?.crop?.status === "mature"
    && nextTile?.crop === null
    && nextState.score > previousState.score
    && previousTile.id === tutorialState.plantedTileId;
  const tutorialCrop = tutorialState.plantedTileId === null
    ? null
    : nextState.tiles.find((tile) => tile.id === tutorialState.plantedTileId);
  const previousTutorialCrop = tutorialState.plantedTileId === null
    ? null
    : previousState.tiles.find((tile) => tile.id === tutorialState.plantedTileId);
  const wasConnectedForTutorial = previousTutorialCrop?.crop !== null
    && previousTutorialCrop?.crop !== undefined
    && isCropConnectedToWater(previousTutorialCrop, previousState.tiles);
  const connectedForTutorial = irrigated
    && tutorialState.stepIndex === 3
    && !wasConnectedForTutorial
    && tutorialCrop?.crop !== null
    && tutorialCrop?.crop !== undefined
    && isCropConnectedToWater(tutorialCrop, nextState.tiles);
  if (soundEnabled) {
    const soundName = planted
      ? "plant"
      : irrigated
        ? "irrigate"
        : removed
          ? "remove"
          : harvested
            ? "harvest"
            : nextState.feedback !== previousState.feedback
              ? "error"
              : null;
    if (soundName !== null) {
      playSound(soundName);
    }
  }
  if (harvested && previousTile.crop?.status === "mature") {
    harvestEffect = {
      tileId,
      points: nextState.score - previousState.score,
      startedAt: performance.now(),
    };
  }
  if (planted || irrigated || removed || harvested) {
    previewTileId = null;
  }
  setGameState(nextState);
  if (planted) {
    const crop = CROP_DEFINITIONS[nextTile.crop.type];
    announceStatus(`${crop.name} planted at row ${previousTile.row + 1}, column ${previousTile.column + 1}.`);
  } else if (irrigated) {
    announceStatus(nextState.feedback?.message || `Irrigation placed. ${nextState.water.available.toFixed(1)} water remains.`);
  } else if (removed) {
    announceStatus("Irrigation channel removed. Setup water is not refunded.");
  } else if (harvested && previousTile.crop?.status === "mature") {
    const crop = CROP_DEFINITIONS[previousTile.crop.type];
    announceStatus(`${crop.name} harvested for ${nextState.score - previousState.score} points.`);
  } else if (harvested) {
    announceStatus("Withered crop cleared. No points were earned.");
  } else if (nextState.feedback?.message) {
    announceStatus(nextState.feedback.message);
  }
  if (planted) {
    recordTutorialEvent({
      type: "CROP_PLANTED",
      cropId: nextTile.crop.type,
      tileId,
    });
  }
  if (connectedForTutorial) {
    recordTutorialEvent({
      type: "CROP_CONNECTED",
      tileId: tutorialCrop.id,
    });
    if (tutorialCrop.crop.status === "mature") {
      recordTutorialEvent({
        type: "CROP_MATURED",
        tileId: tutorialCrop.id,
      });
    }
  }
  if (harvestedForTutorial) {
    recordTutorialEvent({
      type: "CROP_HARVESTED",
      cropId: previousTile.crop.type,
      tileId,
    });
  }
}

function selectTool(tool) {
  if (state.phase !== GAME_PHASE.PLAYING) {
    return;
  }
  selectedTool = tool;
  if (previewTileId === null) {
    previewTileId = `tile-${keyboardCursor.row}-${keyboardCursor.column}`;
  }
  refreshHud();
}

function selectIrrigationPattern(pattern) {
  if (
    state.phase !== GAME_PHASE.PLAYING
    || !["single", "route"].includes(pattern)
  ) {
    return;
  }
  irrigationPattern = pattern;
  if (state.level.id === LEVEL_ONE_ID && selectedTool === "irrigate") {
    recordTutorialEvent({
      type: "IRRIGATION_PATTERN_SELECTED",
      pattern,
    });
  }
  refreshHud();
}

function handleKeyDown(event) {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }

  const key = event.key.toLowerCase();
  if (
    elements.helpDialog.open
    || elements.restartDialog.open
    || elements.resetProgressDialog.open
  ) {
    return;
  }
  const boardOrPageFocused = (
    event.target === canvas
    || event.target === document.body
    || event.target === document.documentElement
  );
  if (key === "escape") {
    if (state.phase === GAME_PHASE.PLAYING) {
      togglePause();
    }
    return;
  }
  if (
    (key === " " || key === "p")
    && boardOrPageFocused
    && [GAME_PHASE.PLAYING, GAME_PHASE.PAUSED].includes(state.phase)
  ) {
    event.preventDefault();
    togglePause();
    return;
  }
  if (key === "r" && boardOrPageFocused && state.phase !== GAME_PHASE.MENU) {
    event.preventDefault();
    openRestartDialog();
    return;
  }
  if (key === "d" && boardOrPageFocused) {
    if (!debugModeAvailable) {
      return;
    }
    event.preventDefault();
    debugOverlay = !debugOverlay;
    refreshHud();
    return;
  }

  if (event.target === canvas && state.phase === GAME_PHASE.PLAYING) {
    const movement = {
      arrowup: { row: -1, column: 0 },
      arrowdown: { row: 1, column: 0 },
      arrowleft: { row: 0, column: -1 },
      arrowright: { row: 0, column: 1 },
    }[key];
    if (movement) {
      event.preventDefault();
      keyboardCursor = {
        row: Math.max(0, Math.min(state.level.rows - 1, keyboardCursor.row + movement.row)),
        column: Math.max(0, Math.min(state.level.columns - 1, keyboardCursor.column + movement.column)),
      };
      previewTileId = `tile-${keyboardCursor.row}-${keyboardCursor.column}`;
      keyboardCursorActive = true;
      refreshHud();
      return;
    }
    if (key === "enter") {
      event.preventDefault();
      performSelectedAction(`tile-${keyboardCursor.row}-${keyboardCursor.column}`);
      return;
    }
  }

  const shortcutNumber = Number(key);
  const toolIndex = shortcutNumber - 1;
  if (
    boardOrPageFocused
    && state.phase === GAME_PHASE.PLAYING
    && toolIndex >= 0
    && toolIndex < elements.tools.length
  ) {
    event.preventDefault();
    selectTool(elements.tools[toolIndex].dataset.tool);
    return;
  }
  const cropIndex = shortcutNumber - 5;
  if (
    boardOrPageFocused
    && [GAME_PHASE.MENU, GAME_PHASE.PLAYING].includes(state.phase)
    && cropIndex >= 0
    && cropIndex < elements.crops.length
  ) {
    event.preventDefault();
    handleCropSelection(elements.crops[cropIndex].dataset.crop);
  }
}

elements.primary.addEventListener("click", handlePrimaryControl, {
  signal: eventController.signal,
});
elements.pause.addEventListener("click", () => {
  togglePause();
}, { signal: eventController.signal });
elements.restart.addEventListener("click", () => {
  openRestartDialog();
}, { signal: eventController.signal });
elements.restartCancel.addEventListener("click", () => {
  elements.restartDialog.close();
}, { signal: eventController.signal });
elements.restartConfirm.addEventListener("click", confirmRestart, {
  signal: eventController.signal,
});
elements.resetProgress.addEventListener("click", openResetProgressDialog, {
  signal: eventController.signal,
});
elements.resetProgressCancel.addEventListener("click", () => {
  elements.resetProgressDialog.close();
}, { signal: eventController.signal });
elements.resetProgressConfirm.addEventListener("click", confirmResetProgress, {
  signal: eventController.signal,
});
elements.resultsRetry.addEventListener("click", retryResult, {
  signal: eventController.signal,
});
elements.resultsNext.addEventListener("click", advanceFromResults, {
  signal: eventController.signal,
});
elements.resultsLevelSelect.addEventListener("click", returnToLevelSelect, {
  signal: eventController.signal,
});
elements.resultsMainMenu.addEventListener("click", returnToMainMenu, {
  signal: eventController.signal,
});
elements.restartDialog.addEventListener("click", (event) => {
  if (event.target === elements.restartDialog) {
    elements.restartDialog.close();
  }
}, { signal: eventController.signal });
elements.resetProgressDialog.addEventListener("click", (event) => {
  if (event.target === elements.resetProgressDialog) {
    elements.resetProgressDialog.close();
  }
}, { signal: eventController.signal });
elements.sound.addEventListener("click", async () => {
  try {
    soundEnabled = await setSoundEnabled(!soundEnabled);
    systemMessage = "";
    refreshHud();
    if (soundEnabled) {
      playSound("confirm");
    }
  } catch (error) {
    soundEnabled = false;
    systemMessage = `Sound could not be enabled: ${error.message}`;
    refreshHud();
  }
}, { signal: eventController.signal });
elements.help.addEventListener("click", () => {
  if (!elements.helpDialog.open) {
    elements.helpDialog.showModal();
  }
}, { signal: eventController.signal });
elements.helpClose.addEventListener("click", () => {
  elements.helpDialog.close();
}, { signal: eventController.signal });
elements.tutorialClose.addEventListener("click", () => {
  tutorialState = hideLevelOneTutorial(tutorialState);
  refreshHud();
}, { signal: eventController.signal });
elements.tutorialReplay.addEventListener("click", replayLevelOneTutorial, {
  signal: eventController.signal,
});
elements.helpDialog.addEventListener("click", (event) => {
  if (event.target === elements.helpDialog) {
    elements.helpDialog.close();
  }
}, { signal: eventController.signal });
elements.helpDialog.addEventListener("keydown", closeDialogOnEscape, {
  signal: eventController.signal,
});
elements.restartDialog.addEventListener("keydown", closeDialogOnEscape, {
  signal: eventController.signal,
});
elements.resetProgressDialog.addEventListener("keydown", closeDialogOnEscape, {
  signal: eventController.signal,
});
elements.debug.addEventListener("click", () => {
  if (!debugModeAvailable) {
    return;
  }
  debugOverlay = !debugOverlay;
  refreshHud();
}, { signal: eventController.signal });
for (const button of elements.tools) {
  button.addEventListener("click", () => {
    selectTool(button.dataset.tool);
  }, { signal: eventController.signal });
}
for (const button of elements.irrigationPatternButtons) {
  button.addEventListener("click", () => {
    selectIrrigationPattern(button.dataset.irrigationPattern);
  }, { signal: eventController.signal });
}
for (const button of elements.crops) {
  button.addEventListener("click", () => {
    handleCropSelection(button.dataset.crop);
  }, { signal: eventController.signal });
}
canvas.addEventListener("pointerdown", handlePointerDown, {
  signal: eventController.signal,
});
canvas.addEventListener("pointermove", handlePointerMove, {
  signal: eventController.signal,
});
canvas.addEventListener("pointerleave", handlePointerLeave, {
  signal: eventController.signal,
});
window.addEventListener("keydown", handleKeyDown, { signal: eventController.signal });
reducedMotionPreference.addEventListener("change", (event) => {
  reducedMotion = event.matches;
}, { signal: eventController.signal });
window.addEventListener("resize", resizeCanvas, { signal: eventController.signal });
document.addEventListener("visibilitychange", handleVisibilityChange, {
  signal: eventController.signal,
});
window.addEventListener("pagehide", handlePageHide, {
  signal: eventController.signal,
});
window.addEventListener("pageshow", handlePageShow, {
  signal: eventController.signal,
});
resizeObserver.observe(canvas);
resizeCanvas();
refreshHud();
if (!document.hidden) {
  animationLoop.start();
}

function cleanup() {
  animationLoop.stop();
  resizeObserver.disconnect();
  eventController.abort();
}
