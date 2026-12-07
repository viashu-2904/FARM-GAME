import { TERRAIN } from "../levels/campaign.js";

const PLANTABLE_TERRAIN = new Set([TERRAIN.SOIL, TERRAIN.FERTILE_SOIL]);

export function isTileOccupied(tile) {
  return tile.crop !== null || tile.irrigation !== null;
}

export function canPlantOnTile(tile) {
  return PLANTABLE_TERRAIN.has(tile.terrain) && !isTileOccupied(tile);
}

export function canPlaceIrrigationChannel(tile) {
  return PLANTABLE_TERRAIN.has(tile.terrain) && !isTileOccupied(tile);
}

export function isRoutableTile(tile) {
  return tile.terrain === TERRAIN.WATER_SOURCE
    || (tile.terrain === TERRAIN.IRRIGATION_CHANNEL && tile.irrigation !== null);
}

function getTileAt(tiles, row, column) {
  return tiles.find((tile) => tile.row === row && tile.column === column) || null;
}

export function getOrthogonalNeighbors(tile, tiles) {
  return [
    getTileAt(tiles, tile.row - 1, tile.column),
    getTileAt(tiles, tile.row + 1, tile.column),
    getTileAt(tiles, tile.row, tile.column - 1),
    getTileAt(tiles, tile.row, tile.column + 1),
  ].filter(Boolean);
}

export function isCropConnectedToWater(tile, tiles) {
  return getOrthogonalNeighbors(tile, tiles).some((neighbor) => (
    neighbor.terrain === TERRAIN.IRRIGATION_CHANNEL
    && neighbor.irrigation !== null
    && neighbor.irrigation.connected
  ));
}

export function recomputeIrrigationConnections(tiles) {
  const connected = new Set();
  const queue = tiles.filter((tile) => tile.terrain === TERRAIN.WATER_SOURCE);

  while (queue.length > 0) {
    const current = queue.shift();
    for (const neighbor of getOrthogonalNeighbors(current, tiles)) {
      if (
        neighbor.terrain === TERRAIN.IRRIGATION_CHANNEL
        && neighbor.irrigation !== null
        && !connected.has(neighbor.id)
      ) {
        connected.add(neighbor.id);
        queue.push(neighbor);
      }
    }
  }

  return tiles.map((tile) => {
    if (tile.irrigation === null || tile.irrigation.connected === connected.has(tile.id)) {
      return tile;
    }
    return {
      ...tile,
      irrigation: { ...tile.irrigation, connected: connected.has(tile.id) },
    };
  });
}
