import { GAME_PHASE } from "../state/game-state.js";
import { CAMPAIGN_LEVELS } from "../levels/campaign.js";

const TOOL_LABELS = Object.freeze({
  plant: "Plant",
  irrigate: "Irrigate",
  harvest: "Harvest",
});

export function updateHud(state, selectedTool, elements) {
  const seconds = Math.ceil(state.timer.remainingMs / 1000);
  const statusByPhase = {
    [GAME_PHASE.MENU]: `${state.level.name}: plant, irrigate, and harvest to reach ${state.level.targetScore} points.`,
    [GAME_PHASE.PLAYING]: `Score ${state.score}/${state.level.targetScore} · Water ${state.water.available.toFixed(1)}/${state.water.capacity} · ${seconds}s`,
    [GAME_PHASE.PAUSED]: "Paused — the timer, crops, and hazards are frozen.",
    [GAME_PHASE.LEVEL_WON]: `Harvest secured! Final score: ${state.score}.`,
    [GAME_PHASE.LEVEL_LOST]: `Time ran out. Score: ${state.score}.`,
    [GAME_PHASE.CAMPAIGN_COMPLETE]: "All four levels complete. Start again for another season.",
  };

  elements.status.textContent = statusByPhase[state.phase];
  elements.instructions.textContent = state.phase === GAME_PHASE.PLAYING
    ? `Selected: ${TOOL_LABELS[selectedTool]}. Click plots to use it; press P to pause.`
    : "Plant a crop, irrigate it, then harvest when it ripens.";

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

  for (const button of elements.tools) {
    button.disabled = state.phase !== GAME_PHASE.PLAYING;
    button.setAttribute("aria-pressed", String(button.dataset.tool === selectedTool));
  }
}
