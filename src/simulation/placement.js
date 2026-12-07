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
    || (
      tile.terrain === TERRAIN.IRRIGATION_CHANNEL
      && tile.irrigation !== null
      && tile.geometryBlocked !== true
    );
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
    && neighbor.geometryBlocked !== true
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
        && neighbor.geometryBlocked !== true
        && !connected.has(neighbor.id)
      ) {
        connected.add(neighbor.id);
        queue.push(neighbor);
      }
    }
  }

  return tiles.map((tile) => {
    const isConnected = tile.geometryBlocked !== true && connected.has(tile.id);
    if (tile.irrigation === null || tile.irrigation.connected === isConnected) {
      return tile;
    }
    return {
      ...tile,
      irrigation: { ...tile.irrigation, connected: isConnected },
    };
  });
}

export function findIrrigationRoute(tiles, targetTileId) {
  const target = tiles.find((tile) => tile.id === targetTileId);
  if (!target || !canPlaceIrrigationChannel(target)) {
    return null;
  }

  const roots = tiles.filter((tile) => (
    tile.terrain === TERRAIN.WATER_SOURCE
    || (
      tile.terrain === TERRAIN.IRRIGATION_CHANNEL
      && tile.geometryBlocked !== true
      && tile.irrigation?.connected === true
    )
  ));
  const rootIds = new Set(roots.map((tile) => tile.id));
  const visited = new Set(rootIds);
  const previous = new Map();
  const queue = [...roots];
  let queueIndex = 0;
  let reachedTarget = false;

  while (queueIndex < queue.length && !reachedTarget) {
    const current = queue[queueIndex];
    queueIndex += 1;
    for (const neighbor of getOrthogonalNeighbors(current, tiles)) {
      if (visited.has(neighbor.id)) {
        continue;
      }
      if (
        !isRoutableTile(neighbor)
        && !canPlaceIrrigationChannel(neighbor)
      ) {
        continue;
      }

      visited.add(neighbor.id);
      previous.set(neighbor.id, current.id);
      if (neighbor.id === targetTileId) {
        reachedTarget = true;
        break;
      }
      queue.push(neighbor);
    }
  }

  if (!reachedTarget) {
    return null;
  }

  const route = [];
  let currentId = targetTileId;
  while (!rootIds.has(currentId)) {
    const tile = tiles.find((candidate) => candidate.id === currentId);
    if (tile && canPlaceIrrigationChannel(tile)) {
      route.push(currentId);
    }
    currentId = previous.get(currentId);
    if (currentId === undefined) {
      return null;
    }
  }

  return route.reverse();
}
