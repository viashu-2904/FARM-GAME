import { findTileAtPoint, LOGICAL_HEIGHT, LOGICAL_WIDTH } from "../rendering/board-layout.js";
import { fitCanvasToViewport } from "../rendering/fit-canvas.js";

const ACTION_FOR_TOOL = Object.freeze({
  plant: "PLANT",
  irrigate: "IRRIGATE",
  harvest: "HARVEST",
});

export function getTileAtPointer(canvas, clientX, clientY, level, tiles) {
  const bounds = canvas.getBoundingClientRect();
  const viewport = fitCanvasToViewport(bounds.width, bounds.height, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  const x = (clientX - bounds.left - viewport.offsetX) / viewport.scale;
  const y = (clientY - bounds.top - viewport.offsetY) / viewport.scale;
  return findTileAtPoint(x, y, level, tiles);
}

export function createTileAction(tool, tileId) {
  const type = ACTION_FOR_TOOL[tool];
  return type && tileId ? { type, tileId } : null;
}
