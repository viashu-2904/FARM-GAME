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

export function updateHud(
  state,
  selectedTool,
  selectedCropId,
  irrigationPattern,
  elements,
  debugOverlay,
  irrigationPreview,
  cropStatusMessage = null,
) {
  const seconds = Math.ceil(state.timer.remainingMs / 1000);
  const selectedCrop = selectedCropId === null ? null : getCropDefinition(selectedCropId);
  const statusByPhase = {
    [GAME_PHASE.MENU]: `${state.level.name}: reach ${state.level.targetScore} points · Seeds ${state.seeds.available}/${state.seeds.capacity}`,
    [GAME_PHASE.PLAYING]: `Score ${state.score}/${state.level.targetScore} · Seeds ${state.seeds.available}/${state.seeds.capacity} · ${seconds}s`,
    [GAME_PHASE.PAUSED]: "Paused — the timer, crops, and hazards are frozen.",
    [GAME_PHASE.LEVEL_WON]: `Harvest secured! Final score: ${state.score}.`,
    [GAME_PHASE.LEVEL_LOST]: `Time ran out. Score: ${state.score}.`,
    [GAME_PHASE.CAMPAIGN_COMPLETE]: "All four levels complete. Start again for another season.",
  };

  elements.status.textContent = `${statusByPhase[state.phase]} · Water ${state.water.available.toFixed(1)}/${state.water.capacity}`;
  elements.instructions.textContent = state.feedback?.message || cropStatusMessage || (
    state.phase === GAME_PHASE.PLAYING
      ? `${selectedCrop ? `${selectedCrop.name} selected · ` : "No crop selected · "}${TOOL_LABELS[selectedTool]}. Click/tap a tile; focus the board and use arrows + Enter. Esc deselects; P pauses, D toggles debug.`
      : "Plant crops on soil, route channels from the water source, then harvest ripe crops."
  );

  elements.primary.hidden = state.phase === GAME_PHASE.PLAYING;
  elements.primary.textContent = ({
    [GAME_PHASE.MENU]: "Start level",
    [GAME_PHASE.PAUSED]: "Resume",
    [GAME_PHASE.LEVEL_WON]: state.levelIndex + 1 < CAMPAIGN_LEVELS.length ? "Next level" : "Finish campaign",
    [GAME_PHASE.LEVEL_LOST]: "Retry level",
    [GAME_PHASE.CAMPAIGN_COMPLETE]: "Play again",
  })[state.phase] || "";
  elements.pause.disabled = ![GAME_PHASE.PLAYING, GAME_PHASE.PAUSED].includes(state.phase);
  elements.pause.textContent = state.phase === GAME_PHASE.PAUSED ? "Resume" : "Pause";
  elements.restart.hidden = state.phase === GAME_PHASE.MENU;
  elements.debug.textContent = `Debug: ${debugOverlay ? "On" : "Off"}`;
  elements.debug.setAttribute("aria-pressed", String(debugOverlay));

  for (const button of elements.tools) {
    button.disabled = state.phase !== GAME_PHASE.PLAYING;
    button.setAttribute("aria-pressed", String(button.dataset.tool === selectedTool));
  }
  const irrigationButton = elements.tools.find((button) => button.dataset.tool === "irrigate");
  const setupCost = state.level.irrigation.setupCost;
  const upkeep = state.level.irrigation.waterPerSecond;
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
  for (const button of elements.crops) {
    const definition = getCropDefinition(button.dataset.crop);
    if (definition === null) {
      throw new Error(`Unknown crop palette entry: ${button.dataset.crop}`);
    }

    const available = isCropAvailable(definition.id, state.level.id);
    const unlockLevel = CAMPAIGN_LEVELS.find((level) => definition.availableLevels.includes(level.id));
    const seedLabel = definition.seedCost === 1 ? "seed" : "seeds";
    const details = available
      ? `${definition.seedCost} ${seedLabel} · ${definition.waterPerGrowthCycle.toFixed(1)} water/cycle · ${definition.growthDurationMs / 1000}s · ${definition.scoreValue} pts`
      : `Unlocks ${unlockLevel?.name || "later"}`;
    button.disabled = !cropSelectionEnabled || !available;
    button.setAttribute("aria-pressed", String(definition.id === selectedCropId));
    const accessibleDetails = available
      ? `Costs ${definition.seedCost} ${seedLabel}, uses ${definition.waterPerGrowthCycle.toFixed(1)} water per growth cycle, grows in ${definition.growthDurationMs / 1000} seconds, and yields ${definition.scoreValue} points`
      : details;
    button.setAttribute("aria-label", `${definition.name}. ${accessibleDetails}.`);
    button.title = button.getAttribute("aria-label");
    button.querySelector(".crop-name").textContent = definition.name;
    button.querySelector(".crop-details").textContent = details;
    button.querySelector(".crop-swatch").style.setProperty(
      "--crop-color",
      definition.visualStages[0].produceColor,
    );
  }
}
