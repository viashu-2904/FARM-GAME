import { GAME_PHASE } from "../state/game-state.js";
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  getBoardBounds,
  getTileBounds,
} from "./board-layout.js";
import { TERRAIN } from "../levels/campaign.js";
import { getCropDefinition, getCropVisualStage } from "../levels/crops.js";
import { canPlaceIrrigationChannel, canPlantOnTile, isRoutableTile } from "../simulation/placement.js";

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

const FERTILE_SEED_MARKS = Object.freeze([
  Object.freeze([17, 15]),
  Object.freeze([54, 53]),
  Object.freeze([58, 18]),
  Object.freeze([14, 56]),
]);
const DRY_GROUND_CRACKS = Object.freeze([
  Object.freeze([20, 17, -5, 10]),
  Object.freeze([50, 20, 5, 11]),
  Object.freeze([37, 51, -7, 9]),
]);
const FLOW_LINE_DASH = Object.freeze([3, 13]);
const GROWTH_LINE_DASH = Object.freeze([3, 3]);
const POINTER_PREVIEW_DASH = Object.freeze([8, 3]);
const KEYBOARD_PREVIEW_DASH = Object.freeze([6, 4]);
const HAZARD_LINE_DASH = Object.freeze([7, 4]);
const SOLID_LINE_DASH = Object.freeze([]);

const levelRenderLayouts = new WeakMap();

function getLevelRenderLayout(level) {
  let layout = levelRenderLayouts.get(level);
  if (layout !== undefined) {
    return layout;
  }

  const tileCount = level.rows * level.columns;
  const boundsByIndex = new Array(tileCount);
  const neighborsByIndex = new Array(tileCount);
  const tileIndexById = new Map();
  for (let row = 0; row < level.rows; row += 1) {
    for (let column = 0; column < level.columns; column += 1) {
      const index = row * level.columns + column;
      boundsByIndex[index] = getTileBounds({ row, column }, level);
      tileIndexById.set(`tile-${row}-${column}`, index);
      const neighbors = [];
      if (row > 0) neighbors.push(index - level.columns);
      if (row + 1 < level.rows) neighbors.push(index + level.columns);
      if (column > 0) neighbors.push(index - 1);
      if (column + 1 < level.columns) neighbors.push(index + 1);
      neighborsByIndex[index] = neighbors;
    }
  }

  layout = {
    board: getBoardBounds(level),
    boundsByIndex,
    neighborsByIndex,
    tileIndexById,
  };
  levelRenderLayouts.set(level, layout);
  return layout;
}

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
    for (const [x, y] of FERTILE_SEED_MARKS) {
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
  for (const [x, y, dx, dy] of DRY_GROUND_CRACKS) {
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

function drawIrrigation(
  context,
  tile,
  tiles,
  level,
  bounds,
  neighborIndices,
  boundsByIndex,
  timeMs,
  reducedMotion,
) {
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

  context.lineCap = "round";
  let connectionCount = 0;
  for (const neighborIndex of neighborIndices) {
    const neighbor = tiles[neighborIndex];
    if (!isRoutableTile(neighbor)) {
      continue;
    }
    const neighborBounds = boundsByIndex[neighborIndex];
    drawIrrigationLink(
      context,
      centerX,
      centerY,
      neighborBounds.left + neighborBounds.width / 2,
      neighborBounds.top + neighborBounds.height / 2,
      connected,
      reducedMotion,
      timeMs,
    );
    connectionCount += 1;
  }
  if (connectionCount === 0) {
    drawIrrigationLink(
      context,
      centerX,
      centerY,
      centerX - 18,
      centerY,
      connected,
      reducedMotion,
      timeMs,
    );
    drawIrrigationLink(
      context,
      centerX,
      centerY,
      centerX + 18,
      centerY,
      connected,
      reducedMotion,
      timeMs,
    );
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

function drawIrrigationLink(
  context,
  centerX,
  centerY,
  endX,
  endY,
  connected,
  reducedMotion,
  timeMs,
) {
  context.strokeStyle = "#1c393b";
  context.lineWidth = 19;
  context.beginPath();
  context.moveTo(centerX, centerY);
  context.lineTo(endX, endY);
  context.stroke();
  context.strokeStyle = connected ? PALETTE.water : "#b38a58";
  context.lineWidth = 13;
  context.beginPath();
  context.moveTo(centerX, centerY);
  context.lineTo(endX, endY);
  context.stroke();
  if (connected && !reducedMotion) {
    context.strokeStyle = PALETTE.channelFlow;
    context.lineWidth = 3;
    context.setLineDash(FLOW_LINE_DASH);
    context.lineDashOffset = -(timeMs / 65) % 16;
    context.beginPath();
    context.moveTo(centerX, centerY);
    context.lineTo(endX, endY);
    context.stroke();
    context.setLineDash(SOLID_LINE_DASH);
  }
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
    context.setLineDash(GROWTH_LINE_DASH);
    context.beginPath();
    context.arc(centerX, centerY + 2, radius + 8, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash(SOLID_LINE_DASH);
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

function drawPreviewTile(
  context,
  state,
  preview,
  tileId,
  boundsByIndex,
  tileIndexById,
  timeMs,
  reducedMotion,
) {
  const tileIndex = tileIndexById.get(tileId);
  const tile = tileIndex === undefined ? undefined : state.tiles[tileIndex];
  if (tile === undefined) {
    return;
  }
  const bounds = boundsByIndex[tileIndex];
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
  context.setLineDash(preview.keyboard ? KEYBOARD_PREVIEW_DASH : POINTER_PREVIEW_DASH);
  roundedRect(context, bounds.left + 3, bounds.top + 3, bounds.width - 8, bounds.height - 9, 8);
  context.stroke();
  context.setLineDash(SOLID_LINE_DASH);
}

function drawPlacementPreview(
  context,
  state,
  preview,
  layout,
  timeMs,
  reducedMotion,
) {
  if (preview === null) {
    return;
  }
  const previewTiles = preview.tileIds;
  if (previewTiles === null || previewTiles === undefined || previewTiles.length === 0) {
    drawPreviewTile(
      context,
      state,
      preview,
      preview.tileId,
      layout.boundsByIndex,
      layout.tileIndexById,
      timeMs,
      reducedMotion,
    );
  } else {
    for (const tileId of previewTiles) {
      drawPreviewTile(
        context,
        state,
        preview,
        tileId,
        layout.boundsByIndex,
        layout.tileIndexById,
        timeMs,
        reducedMotion,
      );
    }
  }
  const focusIndex = layout.tileIndexById.get(preview.tileId);
  if (focusIndex !== undefined && preview.valid !== null) {
    const bounds = layout.boundsByIndex[focusIndex];
    context.fillStyle = preview.valid ? PALETTE.good : PALETTE.bad;
    context.font = "900 12px system-ui, sans-serif";
    context.textAlign = "right";
    context.fillText(preview.valid ? "OK" : "!", bounds.left + bounds.width - 8, bounds.top + 19);
  }
}

function drawHazardTelegraph(context, state, layout, timeMs, reducedMotion) {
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
    const index = row * state.level.columns + column;
    const tile = state.tiles[index];
    if (tile === undefined) {
      continue;
    }
    const bounds = layout.boundsByIndex[index];
    context.fillStyle = "rgb(255 190 82 / 18%)";
    roundedRect(context, bounds.left + 2, bounds.top + 2, bounds.width - 6, bounds.height - 7, 8);
    context.fill();
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 3;
    context.setLineDash(reducedMotion ? SOLID_LINE_DASH : HAZARD_LINE_DASH);
    roundedRect(context, bounds.left + 4, bounds.top + 4, bounds.width - 10, bounds.height - 11, 7);
    context.stroke();
    context.setLineDash(SOLID_LINE_DASH);
    context.fillStyle = "#513a17";
    roundedRect(context, bounds.left + 9, bounds.top + bounds.height - 20, bounds.width - 20, 12, 4);
    context.fill();
    context.fillStyle = PALETTE.gold;
    context.font = "800 7px system-ui, sans-serif";
    context.textAlign = "center";
    context.fillText(tile.irrigation ? "FLOW AT RISK" : "GATE NEXT", bounds.left + bounds.width / 2, bounds.top + bounds.height - 11);
  }
}

function drawHarvestEffect(context, state, effect, layout, timeMs, reducedMotion) {
  if (effect === null) {
    return;
  }
  const age = timeMs - effect.startedAt;
  if (age < 0 || age > 850) {
    return;
  }
  const tileIndex = layout.tileIndexById.get(effect.tileId);
  if (tileIndex === undefined) {
    return;
  }
  const bounds = layout.boundsByIndex[tileIndex];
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
  const layout = getLevelRenderLayout(state.level);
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

  const board = layout.board;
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
    const index = tile.row * state.level.columns + tile.column;
    drawTerrain(context, tile, layout.boundsByIndex[index], motionTime, reducedMotion);
  }
  for (const tile of state.tiles) {
    if (tile.terrain === TERRAIN.IRRIGATION_CHANNEL) {
      const index = tile.row * state.level.columns + tile.column;
      drawIrrigation(
        context,
        tile,
        state.tiles,
        state.level,
        layout.boundsByIndex[index],
        layout.neighborsByIndex[index],
        layout.boundsByIndex,
        motionTime,
        reducedMotion,
      );
    }
  }
  for (const tile of state.tiles) {
    const index = tile.row * state.level.columns + tile.column;
    const bounds = layout.boundsByIndex[index];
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

  drawPlacementPreview(context, state, placementPreview, layout, motionTime, reducedMotion);
  drawHazardTelegraph(context, state, layout, motionTime, reducedMotion);
  drawHarvestEffect(context, state, harvestEffect, layout, timeMs, reducedMotion);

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
