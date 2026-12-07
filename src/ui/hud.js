import { GAME_PHASE } from "../state/game-state.js";
import { CAMPAIGN_LEVELS } from "../levels/campaign.js";
import {
  CROP_DEFINITIONS,
  getCropDefinition,
  isCropAvailable,
} from "../levels/crops.js";

const TOOL_LABELS = Object.freeze({
  plant: "Plant",
  irrigate: "Irrigation channel",
  harvest: "Harvest",
  remove: "Remove channel (no water refund)",
});

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formatHarvestSummary(harvestedCrops) {
  return Object.values(CROP_DEFINITIONS)
    .map((crop) => `${crop.name} ${harvestedCrops[crop.id] || 0}`)
    .join(" · ");
}

export function updateHud(
  state,
  selectedTool,
  selectedCropId,
  irrigationPattern,
  elements,
  debugOverlay,
  irrigationPreview,
  cropStatusMessage = null,
  soundEnabled = false,
  soundAvailable = true,
  systemMessage = "",
) {
  const seconds = Math.max(0, Math.ceil(state.timer.remainingMs / 1000));
  const selectedCrop = selectedCropId === null ? null : getCropDefinition(selectedCropId);
  const crops = state.tiles.filter((tile) => tile.crop !== null);
  const matureCrops = crops.filter((tile) => tile.crop.status === "mature").length;
  const targetScore = state.level.objective.targetScore;
  const requiredCrops = state.level.objective.requiredCrops || [];
  const requiredHarvestTiles = state.level.objective.requiredHarvestTiles || [];
  const harvestProgress = requiredCrops.map(({ cropId, count }) => {
    const definition = getCropDefinition(cropId);
    if (definition === null) {
      throw new Error(`Unknown crop in objective: ${cropId}`);
    }
    return `${definition.name} ${Math.min(state.harvestedCrops?.[cropId] || 0, count)}/${count}`;
  }).join(" · ");
  const harvestTileProgress = requiredHarvestTiles.map(({ tileId, count, label }) => (
    `${label} ${Math.min(state.harvestedTiles?.[tileId] || 0, count)}/${count}`
  )).join(" · ");
  const scoreRatio = targetScore > 0
    ? Math.max(0, Math.min(1, state.score / targetScore))
    : 0;
  const waterRatio = state.water.capacity > 0
    ? Math.max(0, Math.min(1, state.water.available / state.water.capacity))
    : 0;
  const timerEnabled = state.level.timer.enabled;
  const geometryShift = state.level.geometryShift;
  const shiftRemainingMs = geometryShift === null
    ? null
    : geometryShift.intervalMs - state.geometry.elapsedMs;
  const shiftWarning = shiftRemainingMs !== null
    && shiftRemainingMs <= geometryShift.warningMs;
  const nextGeometryPhase = geometryShift === null
    ? null
    : geometryShift.phases[
      (state.geometry.phaseIndex + 1) % geometryShift.phases.length
    ];
  const shiftWarningText = shiftWarning
    ? `${nextGeometryPhase.name} shifts in ${formatTime(Math.ceil(shiftRemainingMs / 1000))}. Channels may lose flow; crops stay safe.`
    : null;
  const statusByPhase = {
    [GAME_PHASE.MENU]: `Ready to farm · ${state.level.name}`,
    [GAME_PHASE.PLAYING]: `Season underway · ${state.level.name}`,
    [GAME_PHASE.PAUSED]: "Paused · the timer, crops, and hazards are frozen.",
    [GAME_PHASE.LEVEL_WON]: `Level complete · ${state.outcome?.score ?? state.score} points.`,
    [GAME_PHASE.LEVEL_LOST]: `Season ended · ${state.outcome?.score ?? state.score} points.`,
    [GAME_PHASE.CAMPAIGN_COMPLETE]: "Campaign complete. Replay any unlocked level or start again.",
  };

  elements.levelNumber.textContent = `${String(state.levelIndex + 1).padStart(2, "0")} / ${String(CAMPAIGN_LEVELS.length).padStart(2, "0")}`;
  elements.levelName.textContent = state.level.name;
  elements.levelObjective.textContent = [
    state.level.description,
    state.level.objective.description,
    requiredCrops.length > 0 ? `Harvest mix: ${harvestProgress}.` : "",
    requiredHarvestTiles.length > 0 ? `Required plots: ${harvestTileProgress}.` : "",
  ].filter(Boolean).join(" ");
  elements.scoreValue.textContent = `${state.score} / ${targetScore}`;
  elements.scoreMeter.setAttribute("aria-valuemax", String(targetScore));
  elements.scoreMeter.setAttribute(
    "aria-valuenow",
    String(Math.max(0, Math.min(targetScore, state.score))),
  );
  elements.scoreMeter.style.setProperty("--meter-fill", `${scoreRatio * 100}%`);
  elements.waterValue.textContent = `${state.water.available.toFixed(1)} / ${state.water.capacity}`;
  elements.waterMeter.setAttribute("aria-valuemax", String(state.water.capacity));
  elements.waterMeter.setAttribute("aria-valuenow", state.water.available.toFixed(1));
  elements.waterMeter.style.setProperty("--meter-fill", `${waterRatio * 100}%`);
  const lowWater = waterRatio <= 0.25;
  elements.waterLabel.textContent = lowWater ? "Water · LOW" : "Water";
  elements.waterValue.setAttribute(
    "aria-label",
    `${state.water.available.toFixed(1)} of ${state.water.capacity} water remaining${lowWater ? ", low" : ""}`,
  );
  elements.timerMetric.hidden = !timerEnabled;
  const urgent = timerEnabled && state.phase === GAME_PHASE.PLAYING && seconds <= 10;
  elements.timerMetric.dataset.urgent = String(urgent);
  elements.timerValue.textContent = `${formatTime(seconds)}${urgent ? " !" : ""}`;
  elements.timerValue.setAttribute(
    "aria-label",
    `${formatTime(seconds)} remaining${urgent ? ", urgent" : ""}`,
  );
  elements.geometryShift.hidden = geometryShift === null;
  elements.timerMetric.dataset.shiftWarning = String(shiftWarning);
  if (geometryShift !== null) {
    const formattedShiftTime = formatTime(Math.ceil(shiftRemainingMs / 1000));
    elements.geometryShift.textContent = `${shiftWarning ? "Shift" : "Gate"} · ${formattedShiftTime}`;
    elements.geometryShift.setAttribute(
      "aria-label",
      `${nextGeometryPhase.name} shifts in ${formattedShiftTime}.`,
    );
  }
  elements.cropCount.textContent = `${crops.length} planted · ${matureCrops} ripe`;
  elements.cropCount.setAttribute(
    "aria-label",
    `${crops.length} crops planted, ${matureCrops} ripe`,
  );
  elements.waterMetric.dataset.low = String(lowWater);
  elements.status.textContent = statusByPhase[state.phase];
  elements.instructions.textContent = shiftWarningText || state.feedback?.message || systemMessage || cropStatusMessage || (
    state.phase === GAME_PHASE.PLAYING
      ? "Click or tap a tile to use the selected tool. Focus the board for arrow keys and Enter."
      : "Plant crops on soil, route channels from the water source, then harvest ripe crops."
  );
  const terminal = [
    GAME_PHASE.LEVEL_WON,
    GAME_PHASE.LEVEL_LOST,
    GAME_PHASE.CAMPAIGN_COMPLETE,
  ].includes(state.phase) && state.outcome !== null;
  const outcome = terminal ? state.outcome : null;
  const scoreBreakdown = outcome?.scoreBreakdown;
  const outcomeTitle = state.phase === GAME_PHASE.LEVEL_LOST
    ? "Season ended"
    : state.phase === GAME_PHASE.CAMPAIGN_COMPLETE
      ? "Campaign complete"
      : "Level complete";
  const lossMessages = {
    time: "The countdown expired before the objective was completed.",
    seeds: "No seeds or growing crops remain, so the objective can no longer be completed.",
    resources: "Water and seeds are exhausted, and no viable crops remain.",
    unknown: "The season ended before the objective was completed.",
  };
  elements.resultsPanel.hidden = !terminal;
  elements.resultsTitle.textContent = outcomeTitle;
  elements.resultsMessage.textContent = outcome?.kind === "lost"
    ? lossMessages[outcome.reason] || lossMessages.unknown
    : state.phase === GAME_PHASE.CAMPAIGN_COMPLETE
      ? "You completed all four seasons. Replay a level or return to the main menu."
      : `${state.level.name} objective complete.`;
  elements.resultsFinalScore.textContent = `Final score: ${outcome?.score ?? 0}`;
  elements.resultsBreakdown.textContent = scoreBreakdown
    ? `Harvest yield ${scoreBreakdown.harvestYield} + objective ${scoreBreakdown.objectiveBonus} + water efficiency ${scoreBreakdown.waterEfficiencyBonus} + time ${scoreBreakdown.timeBonus}`
    : "";
  const harvestSummary = outcome
    ? formatHarvestSummary(outcome.harvestedCrops)
    : "";
  elements.resultsSummary.textContent = outcome
    ? [
      `Harvest: ${harvestSummary}.`,
      `Water used: ${outcome.waterUsed.toFixed(1)} / ${state.level.startingWater}; remaining: ${outcome.waterRemaining.toFixed(1)}.`,
      timerEnabled
        ? `Time left: ${formatTime(Math.ceil(outcome.timeRemainingMs / 1000))}.`
        : "",
    ].filter(Boolean).join(" ")
    : "";
  elements.resultsRetry.textContent = state.phase === GAME_PHASE.CAMPAIGN_COMPLETE
    ? "Replay campaign"
    : outcome?.kind === "lost"
      ? "Retry level"
      : "Replay level";
  elements.resultsRetry.hidden = !terminal;
  elements.resultsNext.textContent = state.levelIndex + 1 >= CAMPAIGN_LEVELS.length
    ? "Finish campaign"
    : "Next level";
  elements.resultsNext.hidden = state.phase !== GAME_PHASE.LEVEL_WON;
  elements.resultsLevelSelect.hidden = !terminal;
  elements.resultsMainMenu.hidden = !terminal;
  elements.selectedCrop.textContent = selectedCrop?.name || "None";
  elements.selectedTool.textContent = TOOL_LABELS[selectedTool] || "None";
  for (const [index, option] of elements.levelOptions.entries()) {
    const level = CAMPAIGN_LEVELS[index];
    const unlocked = index <= state.campaignProgress.unlockedLevelIndex;
    const bestScore = state.campaignProgress.bestScores[level.id];
    option.value = level.id;
    option.disabled = !unlocked;
    option.textContent = `${String(index + 1).padStart(2, "0")} · ${level.name}${
      unlocked
        ? bestScore === undefined ? "" : ` · Best ${bestScore}`
        : " · Locked"
    }`;
  }
  elements.levelSelect.value = state.level.id;
  elements.levelSelect.disabled = [GAME_PHASE.PLAYING, GAME_PHASE.PAUSED].includes(state.phase);
  elements.tutorialReplay.hidden = state.level.id !== "first-furrow";

  elements.primary.hidden = [
    GAME_PHASE.PLAYING,
    GAME_PHASE.LEVEL_WON,
    GAME_PHASE.LEVEL_LOST,
    GAME_PHASE.CAMPAIGN_COMPLETE,
  ].includes(state.phase);
  elements.primary.textContent = ({
    [GAME_PHASE.MENU]: "Start level",
    [GAME_PHASE.PAUSED]: "Resume",
    [GAME_PHASE.LEVEL_WON]: state.levelIndex + 1 < CAMPAIGN_LEVELS.length ? "Next level" : "Finish campaign",
    [GAME_PHASE.LEVEL_LOST]: "Retry level",
    [GAME_PHASE.CAMPAIGN_COMPLETE]: "Play again",
  })[state.phase] || "";
  elements.pause.disabled = ![GAME_PHASE.PLAYING, GAME_PHASE.PAUSED].includes(state.phase);
  elements.pause.textContent = state.phase === GAME_PHASE.PAUSED ? "Resume" : "Pause";
  elements.restart.hidden = [
    GAME_PHASE.MENU,
    GAME_PHASE.LEVEL_WON,
    GAME_PHASE.LEVEL_LOST,
    GAME_PHASE.CAMPAIGN_COMPLETE,
  ].includes(state.phase);
  elements.resetProgress.hidden = state.phase !== GAME_PHASE.MENU;
  elements.debug.textContent = `Debug: ${debugOverlay ? "On" : "Off"}`;
  elements.debug.setAttribute("aria-pressed", String(debugOverlay));
  elements.sound.disabled = !soundAvailable;
  elements.sound.textContent = soundAvailable
    ? `Sound ${soundEnabled ? "on" : "off"}`
    : "Sound unavailable";
  elements.sound.setAttribute("aria-label", soundAvailable
    ? `Turn sound ${soundEnabled ? "off" : "on"}`
    : "Sound is unavailable in this browser.");
  elements.sound.setAttribute("aria-pressed", String(soundEnabled));

  for (const button of elements.tools) {
    button.disabled = state.phase !== GAME_PHASE.PLAYING;
    button.setAttribute("aria-pressed", String(button.dataset.tool === selectedTool));
  }
  const irrigationButton = elements.tools.find((button) => button.dataset.tool === "irrigate");
  const setupCost = state.level.difficulty.irrigationSetupCost;
  const upkeep = state.level.difficulty.channelWaterPerSecond;
  elements.irrigationCost.textContent = `${setupCost} water · ${upkeep}/s upkeep`;
  irrigationButton.setAttribute(
    "aria-label",
    `Irrigation channel, shortcut 2. Costs ${setupCost} water to place; each connected channel uses ${upkeep} water per second.`,
  );
  irrigationButton.title = irrigationButton.getAttribute("aria-label");
  elements.irrigationPatterns.hidden = (
    state.phase !== GAME_PHASE.PLAYING || selectedTool !== "irrigate"
  );
  for (const button of elements.irrigationPatterns.querySelectorAll("[data-irrigation-pattern]")) {
    button.disabled = state.phase !== GAME_PHASE.PLAYING;
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.irrigationPattern === irrigationPattern),
    );
  }
  elements.irrigationPreview.textContent = irrigationPreview?.message
    || "Hover a tile to preview the pattern and water cost.";

  const cropSelectionEnabled = [GAME_PHASE.MENU, GAME_PHASE.PLAYING].includes(state.phase);
  for (const [index, button] of elements.crops.entries()) {
    const definition = getCropDefinition(button.dataset.crop);
    if (definition === null) {
      throw new Error(`Unknown crop palette entry: ${button.dataset.crop}`);
    }
    const shortcut = index + 5;
    const shortcutHint = button.querySelector(".key-hint");
    if (shortcutHint === null) {
      throw new Error(`Crop palette button ${definition.id} is missing its shortcut hint.`);
    }
    shortcutHint.textContent = String(shortcut);

    const available = isCropAvailable(definition.id, state.level.id);
    const unlockLevel = CAMPAIGN_LEVELS.find(
      (level) => level.availableCrops.includes(definition.id),
    );
    const seedLabel = definition.seedCost === 1 ? "seed" : "seeds";
    const details = available
      ? `${definition.seedCost} ${seedLabel} · ${definition.waterPerGrowthCycle.toFixed(1)} water/cycle · ${definition.growthDurationMs / 1000}s · ${definition.scoreValue} pts`
      : `Unlocks ${unlockLevel?.name || "later"}`;
    button.disabled = !cropSelectionEnabled || !available;
    button.setAttribute("aria-pressed", String(definition.id === selectedCropId));
    const accessibleDetails = available
      ? `Costs ${definition.seedCost} ${seedLabel}, uses ${definition.waterPerGrowthCycle.toFixed(1)} water per growth cycle, grows in ${definition.growthDurationMs / 1000} seconds, and yields ${definition.scoreValue} points`
      : details;
    button.setAttribute(
      "aria-label",
      `${definition.name}. Shortcut ${shortcut}. ${accessibleDetails}.`,
    );
    button.title = button.getAttribute("aria-label");
    button.querySelector(".crop-name").textContent = definition.name;
    button.querySelector(".crop-details").textContent = details;
    button.querySelector(".crop-swatch").style.setProperty(
      "--crop-color",
      definition.visualStages[0].produceColor,
    );
  }
}
