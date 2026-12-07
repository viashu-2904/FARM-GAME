import {
  canvasToGrid,
  gridToCanvas,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
} from "../rendering/board-layout.js";
import { fitCanvasToViewport } from "../rendering/fit-canvas.js";

const ACTION_FOR_TOOL = Object.freeze({
  plant: "PLANT",
  irrigate: "IRRIGATE",
  harvest: "HARVEST",
  remove: "REMOVE_IRRIGATION",
});

export function getTileAtPointer(canvas, clientX, clientY, level, tiles) {
  const cell = screenToGrid(canvas, clientX, clientY, level);
  if (cell === null) {
    return null;
  }
  return tiles.find((tile) => tile.row === cell.row && tile.column === cell.column)?.id ?? null;
}

export function screenToGrid(canvas, clientX, clientY, level) {
  const bounds = canvas.getBoundingClientRect();
  if (bounds.width <= 0 || bounds.height <= 0) {
    return null;
  }
  const viewport = fitCanvasToViewport(bounds.width, bounds.height, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  const x = (clientX - bounds.left - viewport.offsetX) / viewport.scale;
  const y = (clientY - bounds.top - viewport.offsetY) / viewport.scale;
  return canvasToGrid(x, y, level);
}

export function gridToScreen(canvas, row, column, level) {
  const bounds = canvas.getBoundingClientRect();
  if (bounds.width <= 0 || bounds.height <= 0) {
    return null;
  }

  const point = gridToCanvas(row, column, level);
  if (point === null) {
    return null;
  }

  const viewport = fitCanvasToViewport(bounds.width, bounds.height, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  return {
    x: bounds.left + viewport.offsetX + point.x * viewport.scale,
    y: bounds.top + viewport.offsetY + point.y * viewport.scale,
  };
}

export function createTileAction(tool, tileId, irrigationPattern = "single") {
  const type = ACTION_FOR_TOOL[tool];
  if (!type || !tileId) {
    return null;
  }
  if (tool === "irrigate") {
    if (irrigationPattern === "route") {
      return { type: "IRRIGATE_ROUTE", tileId };
    }
    if (irrigationPattern !== "single") {
      throw new RangeError(`Unknown irrigation pattern: ${irrigationPattern}`);
    }
  }
  return { type, tileId };
}
