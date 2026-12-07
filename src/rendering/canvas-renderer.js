import { GAME_PHASE } from "../state/game-state.js";
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  TILE_SIZE,
  getTileBounds,
} from "./board-layout.js";

const PHASE_LABELS = Object.freeze({
  [GAME_PHASE.MENU]: "Ready to farm",
  [GAME_PHASE.PAUSED]: "Paused",
  [GAME_PHASE.LEVEL_WON]: "Level complete!",
  [GAME_PHASE.LEVEL_LOST]: "Season ended",
  [GAME_PHASE.CAMPAIGN_COMPLETE]: "Campaign complete!",
});

export function renderGame(context, state, viewport) {
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, viewport.backingWidth, viewport.backingHeight);
  context.fillStyle = "#203327";
  context.fillRect(0, 0, viewport.backingWidth, viewport.backingHeight);
  context.setTransform(
    viewport.scale * viewport.pixelRatio,
    0,
    0,
    viewport.scale * viewport.pixelRatio,
    viewport.offsetX * viewport.pixelRatio,
    viewport.offsetY * viewport.pixelRatio,
  );
  context.fillStyle = "#203327";
  context.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  for (const tile of state.tiles) {
    const bounds = getTileBounds(tile, state.level);
    context.fillStyle = tile.terrain === "pond" ? "#3d8190" : "#725334";
    context.fillRect(bounds.left, bounds.top, bounds.width, bounds.height);

    if (tile.irrigation.connected) {
      context.strokeStyle = "#65c7d0";
      context.lineWidth = 3;
      context.strokeRect(bounds.left + 3, bounds.top + 3, bounds.width - 6, bounds.height - 6);
    }

    if (tile.crop !== null) {
      const progress = tile.crop.growthMs / tile.crop.requiredGrowthMs;
      context.fillStyle = progress >= 1 ? "#d9c35a" : "#8fba63";
      context.beginPath();
      context.arc(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2, 14 + progress * 8, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#d8e6bd";
      context.fillRect(bounds.left + 8, bounds.top + bounds.height - 10, (bounds.width - 16) * progress, 3);
    }

    context.strokeStyle = "#a88754";
    context.lineWidth = 1;
    context.strokeRect(bounds.left + 0.5, bounds.top + 0.5, bounds.width - 1, bounds.height - 1);
  }

  if (state.phase !== GAME_PHASE.PLAYING) {
    context.fillStyle = "rgb(10 18 12 / 48%)";
    context.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    context.fillStyle = "#f5f0d7";
    context.font = "700 30px system-ui, sans-serif";
    context.textAlign = "center";
    context.fillText(
      PHASE_LABELS[state.phase] || "",
      LOGICAL_WIDTH / 2,
      LOGICAL_HEIGHT / 2,
    );
  }
}
