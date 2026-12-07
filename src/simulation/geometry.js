import { TERRAIN } from "../levels/campaign.js";
import { recomputeIrrigationConnections } from "./placement.js";

export function applyGeometryPhase(tiles, level, phaseIndex) {
  const shift = level.geometryShift;
  if (shift === null) {
    return recomputeIrrigationConnections(tiles);
  }
  const phase = shift.phases[phaseIndex];
  if (!phase) {
    throw new RangeError(`Unknown geometry phase ${phaseIndex} for ${level.id}.`);
  }

  const affectedCells = new Set(shift.phases.flatMap((entry) => (
    entry.cells.map(([row, column]) => `${row},${column}`)
  )));
  const blockedCells = new Set(phase.cells.map(([row, column]) => `${row},${column}`));
  const shiftedTiles = tiles.map((tile) => {
    const key = `${tile.row},${tile.column}`;
    if (!affectedCells.has(key)) {
      return tile;
    }

    const baseTerrain = level.terrainMap[tile.row][tile.column];
    const blocked = blockedCells.has(key);
    if (tile.crop !== null) {
      return { ...tile, terrain: baseTerrain, geometryBlocked: false };
    }
    if (tile.irrigation !== null) {
      return {
        ...tile,
        terrain: TERRAIN.IRRIGATION_CHANNEL,
        geometryBlocked: blocked,
      };
    }
    return {
      ...tile,
      terrain: blocked ? TERRAIN.OBSTACLE : baseTerrain,
      geometryBlocked: false,
    };
  });

  return recomputeIrrigationConnections(shiftedTiles);
}
