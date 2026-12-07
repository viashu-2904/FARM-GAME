import { GAME_PHASE } from "../state/game-state.js";
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  getTileBounds,
} from "./board-layout.js";
import { TERRAIN } from "../levels/campaign.js";
import { canPlaceIrrigationChannel, canPlantOnTile, getOrthogonalNeighbors, isRoutableTile } from "../simulation/placement.js";

const PHASE_LABELS = Object.freeze({
  [GAME_PHASE.MENU]: "Ready to farm",
  [GAME_PHASE.PAUSED]: "Paused",
  [GAME_PHASE.LEVEL_WON]: "Level complete!",
  [GAME_PHASE.LEVEL_LOST]: "Season ended",
  [GAME_PHASE.CAMPAIGN_COMPLETE]: "Campaign complete!",
});

const TERRAIN_COLORS = Object.freeze({
  [TERRAIN.SOIL]: "#725334",
  [TERRAIN.FERTILE_SOIL]: "#4e6f3a",
  [TERRAIN.DRY]: "#9a7951",
  [TERRAIN.WATER_SOURCE]: "#286d88",
  [TERRAIN.IRRIGATION_CHANNEL]: "#705d39",
  [TERRAIN.BOUNDARY]: "#343b3c",
  [TERRAIN.OBSTACLE]: "#57414a",
});

const TERRAIN_DEBUG_LABELS = Object.freeze({
  [TERRAIN.SOIL]: "SOIL",
  [TERRAIN.FERTILE_SOIL]: "FERTILE",
  [TERRAIN.DRY]: "DRY",
  [TERRAIN.WATER_SOURCE]: "SOURCE",
  [TERRAIN.IRRIGATION_CHANNEL]: "CHANNEL",
  [TERRAIN.BOUNDARY]: "BOUNDARY",
  [TERRAIN.OBSTACLE]: "BLOCK",
});

export function renderGame(context, state, viewport, debugOverlay = false) {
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
    context.fillStyle = TERRAIN_COLORS[tile.terrain];
    context.fillRect(bounds.left, bounds.top, bounds.width, bounds.height);

    if (tile.terrain === TERRAIN.DRY) {
      context.strokeStyle = "#c5a577";
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(bounds.left + 16, bounds.top + 18);
      context.lineTo(bounds.left + 30, bounds.top + 31);
      context.lineTo(bounds.left + 24, bounds.top + 44);
      context.moveTo(bounds.left + 52, bounds.top + 20);
      context.lineTo(bounds.left + 42, bounds.top + 35);
      context.lineTo(bounds.left + 56, bounds.top + 50);
      context.stroke();
    }

    if (tile.terrain === TERRAIN.BOUNDARY || tile.terrain === TERRAIN.OBSTACLE) {
      context.strokeStyle = tile.terrain === TERRAIN.BOUNDARY ? "#596263" : "#bd7781";
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(bounds.left + 16, bounds.top + 16);
      context.lineTo(bounds.left + bounds.width - 16, bounds.top + bounds.height - 16);
      context.moveTo(bounds.left + bounds.width - 16, bounds.top + 16);
      context.lineTo(bounds.left + 16, bounds.top + bounds.height - 16);
      context.stroke();
    }

    if (tile.terrain === TERRAIN.WATER_SOURCE) {
      context.fillStyle = "#83d1d6";
      context.beginPath();
      context.arc(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2, 20, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#286d88";
      context.font = "700 11px system-ui, sans-serif";
      context.textAlign = "center";
      context.fillText("WATER", bounds.left + bounds.width / 2, bounds.top + bounds.height / 2 + 4);
    }
  }

  for (const tile of state.tiles) {
    if (tile.terrain !== TERRAIN.IRRIGATION_CHANNEL) {
      continue;
    }

    const bounds = getTileBounds(tile, state.level);
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    const neighbors = getOrthogonalNeighbors(tile, state.tiles).filter(isRoutableTile);
    context.strokeStyle = tile.irrigation.connected ? "#65c7d0" : "#bc9860";
    context.lineWidth = 15;
    context.lineCap = "round";
    if (neighbors.length === 0) {
      context.beginPath();
      context.moveTo(centerX - 18, centerY);
      context.lineTo(centerX + 18, centerY);
      context.stroke();
    } else {
      for (const neighbor of neighbors) {
        const neighborBounds = getTileBounds(neighbor, state.level);
        context.beginPath();
        context.moveTo(centerX, centerY);
        context.lineTo(
          neighborBounds.left + neighborBounds.width / 2,
          neighborBounds.top + neighborBounds.height / 2,
        );
        context.stroke();
      }
    }
    context.fillStyle = tile.irrigation.connected ? "#65c7d0" : "#bc9860";
    context.beginPath();
    context.arc(centerX, centerY, 8, 0, Math.PI * 2);
    context.fill();
  }

  for (const tile of state.tiles) {
    const bounds = getTileBounds(tile, state.level);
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

    if (debugOverlay) {
      context.fillStyle = "rgb(10 18 12 / 75%)";
      context.fillRect(bounds.left + 2, bounds.top + 2, bounds.width - 4, 47);
      context.fillStyle = "#f5f0d7";
      context.font = "10px monospace";
      context.textAlign = "left";
      context.fillText(
        `${tile.row},${tile.column} ${TERRAIN_DEBUG_LABELS[tile.terrain]}`,
        bounds.left + 5,
        bounds.top + 14,
      );
      context.fillText(
        `P:${canPlantOnTile(tile) ? "OK" : "NO"} C:${canPlaceIrrigationChannel(tile) ? "OK" : "NO"}`,
        bounds.left + 5,
        bounds.top + 27,
      );
      const diagnostic = tile.terrain === TERRAIN.IRRIGATION_CHANNEL
        ? `LINK:${tile.irrigation.connected ? "ON" : "OFF"}`
        : `CELL:${canPlantOnTile(tile) || canPlaceIrrigationChannel(tile) ? "OPEN" : "BLOCKED"}`;
      context.fillText(diagnostic, bounds.left + 5, bounds.top + 40);
    }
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
