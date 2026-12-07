import { GAME_PHASE } from "../state/game-state.js";
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  getBoardBounds,
  getTileBounds,
} from "./board-layout.js";
import { TERRAIN } from "../levels/campaign.js";
import { getCropDefinition, getCropVisualStage } from "../levels/crops.js";
import { canPlaceIrrigationChannel, canPlantOnTile, getOrthogonalNeighbors, isRoutableTile } from "../simulation/placement.js";

const PALETTE = Object.freeze({
  field: "#203327",
  fieldEdge: "#3d5138",
  soil: "#795737",
  soilLight: "#a4774d",
  fertile: "#516f3e",
  fertileLight: "#91b76a",
  dry: "#9b7952",
  dryLight: "#d0ad78",
  water: "#28748a",
  waterLight: "#8ce0e2",
  channel: "#2b6370",
  channelFlow: "#b4f1dc",
  blocked: "#313c3b",
  obstacle: "#66505a",
  ink: "#f7f2dc",
  gold: "#f5d875",
  good: "#c5e696",
  bad: "#ff9d87",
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

const CROP_STATUS_LABELS = Object.freeze({
  planted: "PLANTED",
  growing: "GROWING",
  mature: "RIPE",
  withered: "WITHERED",
});

function roundedRect(context, x, y, width, height, radius) {
  const corner = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + corner, y);
  context.lineTo(x + width - corner, y);
  context.quadraticCurveTo(x + width, y, x + width, y + corner);
  context.lineTo(x + width, y + height - corner);
  context.quadraticCurveTo(x + width, y + height, x + width - corner, y + height);
  context.lineTo(x + corner, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - corner);
  context.lineTo(x, y + corner);
  context.quadraticCurveTo(x, y, x + corner, y);
  context.closePath();
}

function drawTileBase(context, bounds, color) {
  roundedRect(context, bounds.left + 1, bounds.top + 2, bounds.width - 2, bounds.height - 2, 10);
  context.fillStyle = "rgb(0 0 0 / 20%)";
  context.fill();
  roundedRect(context, bounds.left, bounds.top, bounds.width - 2, bounds.height - 3, 10);
  context.fillStyle = color;
  context.fill();
  context.save();
  roundedRect(context, bounds.left + 2, bounds.top + 2, bounds.width - 6, bounds.height - 7, 8);
  context.clip();
  context.strokeStyle = "rgb(255 247 214 / 12%)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(bounds.left + 5, bounds.top + 5);
  context.lineTo(bounds.left + bounds.width - 7, bounds.top + 5);
  context.stroke();
  context.restore();
}

function drawSoil(context, bounds, fertile = false) {
  drawTileBase(context, bounds, fertile ? PALETTE.fertile : PALETTE.soil);
  context.save();
  roundedRect(context, bounds.left + 3, bounds.top + 4, bounds.width - 8, bounds.height - 10, 7);
  context.clip();
  context.strokeStyle = fertile ? "rgb(193 223 142 / 34%)" : "rgb(222 177 116 / 30%)";
  context.lineWidth = 2;
  for (let row = 0; row < 3; row += 1) {
    const y = bounds.top + 21 + row * 17;
    context.beginPath();
    context.moveTo(bounds.left + 9, y);
    context.quadraticCurveTo(
      bounds.left + bounds.width / 2,
      y + (row % 2 === 0 ? 4 : -4),
      bounds.left + bounds.width - 11,
      y,
    );
    context.stroke();
  }
  if (fertile) {
    context.fillStyle = PALETTE.fertileLight;
    for (const [x, y] of [[17, 15], [54, 53], [58, 18], [14, 56]]) {
      context.beginPath();
      context.ellipse(bounds.left + x, bounds.top + y, 3, 1.7, -0.5, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.restore();
}

function drawDryGround(context, bounds) {
  drawTileBase(context, bounds, PALETTE.dry);
  context.strokeStyle = PALETTE.dryLight;
  context.lineWidth = 2;
  context.lineCap = "round";
  for (const [x, y, dx, dy] of [[20, 17, -5, 10], [50, 20, 5, 11], [37, 51, -7, 9]]) {
    context.beginPath();
    context.moveTo(bounds.left + x, bounds.top + y);
    context.lineTo(bounds.left + x + dx, bounds.top + y + dy);
    context.lineTo(bounds.left + x + dx + 4, bounds.top + y + dy + 5);
    context.stroke();
  }
  context.fillStyle = "#795b3f";
  context.font = "700 9px system-ui, sans-serif";
  context.textAlign = "center";
  context.fillText("DRY", bounds.left + bounds.width / 2, bounds.top + bounds.height - 8);
}

function drawBlockedGround(context, bounds, boundary = false) {
  drawTileBase(context, bounds, boundary ? PALETTE.blocked : PALETTE.obstacle);
  context.save();
  roundedRect(context, bounds.left + 4, bounds.top + 4, bounds.width - 10, bounds.height - 10, 7);
  context.clip();
  context.strokeStyle = boundary ? "#73817c" : "#b1878d";
  context.lineWidth = boundary ? 4 : 3;
  for (let offset = -bounds.height; offset < bounds.width; offset += 14) {
    context.beginPath();
    context.moveTo(bounds.left + offset, bounds.top + bounds.height);
    context.lineTo(bounds.left + offset + bounds.height, bounds.top);
    context.stroke();
  }
  context.restore();
  if (!boundary) {
    context.fillStyle = "#88737a";
    context.beginPath();
    context.ellipse(bounds.left + 38, bounds.top + 39, 21, 17, -0.2, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#c29ca1";
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = PALETTE.ink;
    context.font = "800 9px system-ui, sans-serif";
    context.textAlign = "center";
    context.fillText("BLOCKED", bounds.left + 38, bounds.top + 67);
  }
}

function drawWaterSource(context, bounds, timeMs) {
  const centerX = bounds.left + bounds.width / 2;
  const centerY = bounds.top + bounds.height / 2 - 2;
  drawTileBase(context, bounds, "#315d56");
  context.fillStyle = "#174b5c";
  context.beginPath();
  context.ellipse(centerX, centerY, 26, 22, -0.12, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = PALETTE.water;
  context.beginPath();
  context.ellipse(centerX, centerY, 21, 17, 0.1, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = PALETTE.waterLight;
  context.lineWidth = 2;
  const ripple = 12 + Math.sin(timeMs / 700) * 3;
  context.beginPath();
  context.ellipse(centerX, centerY, ripple, ripple * 0.55, 0, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = "#c2f0db";
  context.beginPath();
  context.ellipse(centerX - 6, centerY - 5, 4, 2, -0.4, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = PALETTE.ink;
  context.font = "800 9px system-ui, sans-serif";
  context.textAlign = "center";
  context.fillText("SOURCE", centerX, bounds.top + bounds.height - 8);
}

function drawTerrain(context, tile, bounds, timeMs, reducedMotion) {
  switch (tile.terrain) {
    case TERRAIN.SOIL:
    case TERRAIN.IRRIGATION_CHANNEL:
      drawSoil(context, bounds);
      break;
    case TERRAIN.FERTILE_SOIL:
      drawSoil(context, bounds, true);
      break;
    case TERRAIN.DRY:
      drawDryGround(context, bounds);
      break;
    case TERRAIN.WATER_SOURCE:
      drawWaterSource(context, bounds, reducedMotion ? 0 : timeMs);
      break;
    case TERRAIN.BOUNDARY:
      drawBlockedGround(context, bounds, true);
      break;
    case TERRAIN.OBSTACLE:
      drawBlockedGround(context, bounds);
      break;
    default:
      throw new RangeError(`Unknown terrain type: ${tile.terrain}`);
  }
}

function drawIrrigation(context, tile, tiles, level, timeMs, reducedMotion) {
  const bounds = getTileBounds(tile, level);
  const centerX = bounds.left + bounds.width / 2;
  const centerY = bounds.top + bounds.height / 2;
  const connected = tile.irrigation.connected && !tile.geometryBlocked;
  if (tile.geometryBlocked) {
    context.fillStyle = "rgb(126 43 47 / 86%)";
    roundedRect(context, bounds.left + 4, bounds.top + 4, bounds.width - 10, bounds.height - 10, 8);
    context.fill();
    context.strokeStyle = "#ffd1a0";
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(bounds.left + 20, bounds.top + 20);
    context.lineTo(bounds.left + bounds.width - 20, bounds.top + bounds.height - 20);
    context.moveTo(bounds.left + bounds.width - 20, bounds.top + 20);
    context.lineTo(bounds.left + 20, bounds.top + bounds.height - 20);
    context.stroke();
    context.fillStyle = PALETTE.ink;
    context.font = "800 9px system-ui, sans-serif";
    context.textAlign = "center";
    context.fillText("GATE", centerX, bounds.top + bounds.height - 8);
    return;
  }

  const neighbors = getOrthogonalNeighbors(tile, tiles).filter(isRoutableTile);
  const connections = neighbors.length === 0
    ? [{ x: centerX - 18, y: centerY }, { x: centerX + 18, y: centerY }]
    : neighbors.map((neighbor) => {
      const neighborBounds = getTileBounds(neighbor, level);
      return {
        x: neighborBounds.left + neighborBounds.width / 2,
        y: neighborBounds.top + neighborBounds.height / 2,
      };
    });

  context.lineCap = "round";
  for (const endpoint of connections) {
    context.strokeStyle = "#1c393b";
    context.lineWidth = 19;
    context.beginPath();
    context.moveTo(centerX, centerY);
    context.lineTo(endpoint.x, endpoint.y);
    context.stroke();
    context.strokeStyle = connected ? PALETTE.water : "#b38a58";
    context.lineWidth = 13;
    context.beginPath();
    context.moveTo(centerX, centerY);
    context.lineTo(endpoint.x, endpoint.y);
    context.stroke();
    if (connected && !reducedMotion) {
      context.strokeStyle = PALETTE.channelFlow;
      context.lineWidth = 3;
      context.setLineDash([3, 13]);
      context.lineDashOffset = -(timeMs / 65) % 16;
      context.beginPath();
      context.moveTo(centerX, centerY);
      context.lineTo(endpoint.x, endpoint.y);
      context.stroke();
      context.setLineDash([]);
    }
  }
  context.fillStyle = connected ? PALETTE.waterLight : "#e0bd82";
  context.beginPath();
  context.arc(centerX, centerY, 6, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "#e7f2d5";
  context.lineWidth = 1.5;
  context.stroke();
  context.fillStyle = "#112d36";
  roundedRect(context, bounds.left + 21, bounds.top + bounds.height - 17, 34, 11, 4);
  context.fill();
  context.fillStyle = connected ? "#d9fff0" : "#f1dfbd";
  context.font = "800 7px system-ui, sans-serif";
  context.textAlign = "center";
  context.fillText(connected ? "FLOW" : "DRY", centerX, bounds.top + bounds.height - 9);
}

function drawCrop(context, bounds, definition, growthMs, status, timeMs, reducedMotion) {
  const stage = getCropVisualStage(definition, growthMs);
  const progress = Math.max(0, Math.min(1, growthMs / definition.growthDurationMs));
  const centerX = bounds.left + bounds.width / 2;
  const centerY = bounds.top + bounds.height / 2 + 5;
  const withered = status === "withered";
  const growthScale = 0.76 + progress * 0.3;
  const pulse = status === "mature" && !reducedMotion
    ? 1 + Math.sin(timeMs / 700) * 0.025
    : 1;
  const radius = stage.radius * growthScale * pulse;

  context.save();
  context.strokeStyle = withered ? "#8f7357" : "#315c3f";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(centerX, centerY + radius * 0.7);
  context.quadraticCurveTo(centerX - 2, centerY, centerX, centerY - radius * 0.48);
  context.stroke();

  context.fillStyle = withered ? "#947d60" : stage.leafColor;
  for (let leaf = 0; leaf < stage.leafCount; leaf += 1) {
    const angle = (leaf / stage.leafCount) * Math.PI * 2 - Math.PI / 2;
    const leafX = centerX + Math.cos(angle) * radius * 0.48;
    const leafY = centerY + Math.sin(angle) * radius * 0.5;
    context.beginPath();
    context.ellipse(
      leafX,
      leafY,
      radius * (definition.id === "melon" ? 0.62 : 0.52),
      radius * 0.27,
      angle,
      0,
      Math.PI * 2,
    );
    context.fill();
    context.strokeStyle = "rgb(27 55 38 / 55%)";
    context.lineWidth = 1;
    context.stroke();
  }

  context.fillStyle = withered ? "#77614d" : stage.produceColor;
  context.strokeStyle = withered ? "#c4a57e" : "#f4e3b2";
  context.lineWidth = 1.5;
  context.beginPath();
  if (definition.id === "bean") {
    context.ellipse(centerX, centerY + radius * 0.15, radius * 0.38, radius * 0.7, -0.35, 0, Math.PI * 2);
  } else if (definition.id === "melon") {
    context.ellipse(centerX, centerY + radius * 0.18, radius * 0.62, radius * 0.48, -0.15, 0, Math.PI * 2);
  } else {
    context.ellipse(centerX, centerY + radius * 0.14, radius * 0.44, radius * 0.58, 0, 0, Math.PI * 2);
  }
  context.fill();
  context.stroke();

  if (definition.id === "melon" && !withered) {
    context.strokeStyle = "rgb(76 103 58 / 72%)";
    context.lineWidth = 1;
    for (let stripe = -1; stripe <= 1; stripe += 1) {
      context.beginPath();
      context.ellipse(centerX + stripe * radius * 0.23, centerY + radius * 0.18, radius * 0.12, radius * 0.43, -0.15, 0, Math.PI * 2);
      context.stroke();
    }
  } else if (definition.id === "bean" && !withered) {
    context.fillStyle = "#d6e7a5";
    for (let bean = -1; bean <= 1; bean += 1) {
      context.beginPath();
      context.arc(centerX + bean * radius * 0.12, centerY + radius * 0.12, 1.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  context.restore();
  roundedRect(context, bounds.left + 6, bounds.top + 6, bounds.width - 14, 14, 5);
  context.fillStyle = "rgb(16 28 20 / 78%)";
  context.fill();
  context.fillStyle = status === "mature"
    ? PALETTE.gold
    : withered ? PALETTE.bad : "#e5ebd7";
  context.font = "800 8px system-ui, sans-serif";
  context.textAlign = "center";
  context.fillText(CROP_STATUS_LABELS[status] || "", centerX, bounds.top + 16);

  const barWidth = bounds.width - 20;
  roundedRect(context, bounds.left + 10, bounds.top + bounds.height - 10, barWidth, 4, 2);
  context.fillStyle = "rgb(12 22 17 / 82%)";
  context.fill();
  if (!withered) {
    roundedRect(context, bounds.left + 10, bounds.top + bounds.height - 10, barWidth * progress, 4, 2);
    context.fillStyle = status === "mature" ? PALETTE.gold : PALETTE.good;
    context.fill();
  } else {
    context.strokeStyle = PALETTE.bad;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(centerX - 5, bounds.top + bounds.height - 14);
    context.lineTo(centerX + 5, bounds.top + bounds.height - 5);
    context.moveTo(centerX + 5, bounds.top + bounds.height - 14);
    context.lineTo(centerX - 5, bounds.top + bounds.height - 5);
    context.stroke();
  }

  if (status === "mature") {
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.setLineDash([3, 3]);
    context.beginPath();
    context.arc(centerX, centerY + 2, radius + 8, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
  }
}

function drawDebug(context, tile, bounds) {
  roundedRect(context, bounds.left + 3, bounds.top + 3, bounds.width - 9, 47, 6);
  context.fillStyle = "rgb(10 18 12 / 88%)";
  context.fill();
  context.fillStyle = PALETTE.ink;
  context.font = "10px monospace";
  context.textAlign = "left";
  context.fillText(
    `${tile.row},${tile.column} ${TERRAIN_DEBUG_LABELS[tile.terrain]}`,
    bounds.left + 7,
    bounds.top + 15,
  );
  context.fillText(
    `P:${canPlantOnTile(tile) ? "OK" : "NO"} C:${canPlaceIrrigationChannel(tile) ? "OK" : "NO"}`,
    bounds.left + 7,
    bounds.top + 29,
  );
  const diagnostic = tile.terrain === TERRAIN.IRRIGATION_CHANNEL
    ? tile.geometryBlocked
      ? "LINK:GATE"
      : `LINK:${tile.irrigation.connected ? "ON" : "OFF"}`
    : `CELL:${canPlantOnTile(tile) || canPlaceIrrigationChannel(tile) ? "OPEN" : "BLOCKED"}`;
  context.fillText(diagnostic, bounds.left + 7, bounds.top + 42);
}

function drawPlacementPreview(context, state, preview, timeMs, reducedMotion) {
  if (preview === null) {
    return;
  }
  const previewTileIds = preview.tileIds?.length > 0
    ? preview.tileIds
    : [preview.tileId];
  for (const tileId of previewTileIds) {
    const tile = state.tiles.find((candidate) => candidate.id === tileId);
    if (tile === undefined) {
      continue;
    }
    const bounds = getTileBounds(tile, state.level);
    const valid = preview.valid === true;
    const pulse = reducedMotion ? 0 : 0.035 + Math.sin(timeMs / 500) * 0.015;
    context.fillStyle = preview.valid === null
      ? "rgb(245 240 215 / 12%)"
      : valid
        ? `rgb(169 220 121 / ${0.19 + pulse})`
        : "rgb(231 111 99 / 24%)";
    roundedRect(context, bounds.left + 2, bounds.top + 2, bounds.width - 6, bounds.height - 7, 8);
    context.fill();

    if (preview.cropId !== null) {
      const definition = getCropDefinition(preview.cropId);
      if (definition !== null) {
        context.save();
        context.globalAlpha = 0.62;
        drawCrop(context, bounds, definition, 0, "planted", timeMs, reducedMotion);
        context.restore();
      }
    }

    context.strokeStyle = preview.valid === null
      ? PALETTE.ink
      : valid ? PALETTE.good : PALETTE.bad;
    context.lineWidth = 3;
    context.setLineDash(preview.keyboard ? [6, 4] : [8, 3]);
    roundedRect(context, bounds.left + 3, bounds.top + 3, bounds.width - 8, bounds.height - 9, 8);
    context.stroke();
    context.setLineDash([]);
  }
  const focusTile = state.tiles.find((tile) => tile.id === preview.tileId);
  if (focusTile !== undefined && preview.valid !== null) {
    const bounds = getTileBounds(focusTile, state.level);
    context.fillStyle = preview.valid ? PALETTE.good : PALETTE.bad;
    context.font = "900 12px system-ui, sans-serif";
    context.textAlign = "right";
    context.fillText(preview.valid ? "OK" : "!", bounds.left + bounds.width - 8, bounds.top + 19);
  }
}

function drawHazardTelegraph(context, state, timeMs, reducedMotion) {
  const geometryShift = state.level.geometryShift;
  if (geometryShift === null || state.phase !== GAME_PHASE.PLAYING) {
    return;
  }
  const shiftRemainingMs = geometryShift.intervalMs - state.geometry.elapsedMs;
  if (shiftRemainingMs > geometryShift.warningMs) {
    return;
  }
  const nextPhase = geometryShift.phases[
    (state.geometry.phaseIndex + 1) % geometryShift.phases.length
  ];
  for (const [row, column] of nextPhase.cells) {
    const tile = state.tiles.find((candidate) => candidate.row === row && candidate.column === column);
    if (!tile) {
      continue;
    }
    const bounds = getTileBounds(tile, state.level);
    context.fillStyle = "rgb(255 190 82 / 18%)";
    roundedRect(context, bounds.left + 2, bounds.top + 2, bounds.width - 6, bounds.height - 7, 8);
    context.fill();
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 3;
    context.setLineDash(reducedMotion ? [] : [7, 4]);
    roundedRect(context, bounds.left + 4, bounds.top + 4, bounds.width - 10, bounds.height - 11, 7);
    context.stroke();
    context.setLineDash([]);
    context.fillStyle = "#513a17";
    roundedRect(context, bounds.left + 9, bounds.top + bounds.height - 20, bounds.width - 20, 12, 4);
    context.fill();
    context.fillStyle = PALETTE.gold;
    context.font = "800 7px system-ui, sans-serif";
    context.textAlign = "center";
    context.fillText(tile.irrigation ? "FLOW AT RISK" : "GATE NEXT", bounds.left + bounds.width / 2, bounds.top + bounds.height - 11);
  }
}

function drawHarvestEffect(context, state, effect, timeMs, reducedMotion) {
  if (effect === null) {
    return;
  }
  const age = timeMs - effect.startedAt;
  if (age < 0 || age > 850) {
    return;
  }
  const tile = state.tiles.find((candidate) => candidate.id === effect.tileId);
  if (!tile) {
    return;
  }
  const bounds = getTileBounds(tile, state.level);
  const progress = age / 850;
  const centerX = bounds.left + bounds.width / 2;
  const centerY = bounds.top + bounds.height / 2;
  context.save();
  if (reducedMotion) {
    context.fillStyle = PALETTE.gold;
    context.font = "900 16px system-ui, sans-serif";
    context.textAlign = "center";
    context.fillText(`+${effect.points}`, centerX, centerY - 18);
    context.restore();
    return;
  }
  context.globalAlpha = 1 - progress;
  context.strokeStyle = PALETTE.gold;
  context.lineWidth = 4 - progress * 2;
  context.beginPath();
  context.arc(centerX, centerY, 12 + progress * 35, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = PALETTE.gold;
  context.font = "900 16px system-ui, sans-serif";
  context.textAlign = "center";
  context.fillText(`+${effect.points}`, centerX, centerY - 20 - progress * 18);
  context.restore();
}

export function renderGame(
  context,
  state,
  viewport,
  debugOverlay = false,
  placementPreview = null,
  timeMs = 0,
  reducedMotion = false,
  harvestEffect = null,
) {
  const motionTime = reducedMotion ? 0 : timeMs;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, viewport.backingWidth, viewport.backingHeight);
  context.fillStyle = PALETTE.field;
  context.fillRect(0, 0, viewport.backingWidth, viewport.backingHeight);
  context.setTransform(
    viewport.scale * viewport.pixelRatio,
    0,
    0,
    viewport.scale * viewport.pixelRatio,
    viewport.offsetX * viewport.pixelRatio,
    viewport.offsetY * viewport.pixelRatio,
  );
  context.fillStyle = PALETTE.field;
  context.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  const board = getBoardBounds(state.level);
  roundedRect(context, board.left - 13, board.top - 13, board.width + 26, board.height + 26, 20);
  context.fillStyle = "#273b2c";
  context.fill();
  context.strokeStyle = PALETTE.fieldEdge;
  context.lineWidth = 2;
  context.stroke();
  roundedRect(context, board.left - 8, board.top - 8, board.width + 16, board.height + 16, 16);
  context.strokeStyle = "rgb(208 226 177 / 20%)";
  context.lineWidth = 1;
  context.stroke();

  for (const tile of state.tiles) {
    drawTerrain(context, tile, getTileBounds(tile, state.level), motionTime, reducedMotion);
  }
  for (const tile of state.tiles) {
    if (tile.terrain === TERRAIN.IRRIGATION_CHANNEL) {
      drawIrrigation(context, tile, state.tiles, state.level, motionTime, reducedMotion);
    }
  }
  for (const tile of state.tiles) {
    const bounds = getTileBounds(tile, state.level);
    if (tile.crop !== null) {
      const definition = getCropDefinition(tile.crop.type);
      if (definition === null) {
        throw new RangeError(`Unknown planted crop: ${tile.crop.type}`);
      }
      drawCrop(context, bounds, definition, tile.crop.growthMs, tile.crop.status, motionTime, reducedMotion);
    }
    context.strokeStyle = "rgb(235 221 182 / 27%)";
    context.lineWidth = 1;
    roundedRect(context, bounds.left, bounds.top, bounds.width - 2, bounds.height - 3, 10);
    context.stroke();
    if (debugOverlay) {
      drawDebug(context, tile, bounds);
    }
  }

  drawPlacementPreview(context, state, placementPreview, motionTime, reducedMotion);
  drawHazardTelegraph(context, state, motionTime, reducedMotion);
  drawHarvestEffect(context, state, harvestEffect, timeMs, reducedMotion);

  if (state.phase !== GAME_PHASE.PLAYING) {
    context.fillStyle = "rgb(10 18 12 / 54%)";
    context.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    context.fillStyle = PALETTE.ink;
    context.font = "800 30px system-ui, sans-serif";
    context.textAlign = "center";
    context.shadowColor = "rgb(0 0 0 / 65%)";
    context.shadowBlur = 10;
    context.fillText(
      ({
        [GAME_PHASE.MENU]: "Ready to farm",
        [GAME_PHASE.PAUSED]: "Paused",
        [GAME_PHASE.LEVEL_WON]: "Level complete!",
        [GAME_PHASE.LEVEL_LOST]: "Season ended",
        [GAME_PHASE.CAMPAIGN_COMPLETE]: "Campaign complete!",
      })[state.phase] || "",
      LOGICAL_WIDTH / 2,
      LOGICAL_HEIGHT / 2,
    );
    context.shadowBlur = 0;
  }
}
