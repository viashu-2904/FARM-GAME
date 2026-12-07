export const LOGICAL_WIDTH = 960;
export const LOGICAL_HEIGHT = 540;
export const TILE_SIZE = 76;
export const TILE_GAP = 8;

export function getBoardBounds(level) {
  const width = level.columns * TILE_SIZE + (level.columns - 1) * TILE_GAP;
  const height = level.rows * TILE_SIZE + (level.rows - 1) * TILE_GAP;

  return {
    left: (LOGICAL_WIDTH - width) / 2,
    top: (LOGICAL_HEIGHT - height) / 2,
    width,
    height,
  };
}

export function getTileBounds(tile, level) {
  const board = getBoardBounds(level);
  return {
    left: board.left + tile.column * (TILE_SIZE + TILE_GAP),
    top: board.top + tile.row * (TILE_SIZE + TILE_GAP),
    width: TILE_SIZE,
    height: TILE_SIZE,
  };
}

export function findTileAtPoint(x, y, level, tiles) {
  const tile = tiles.find((candidate) => {
    const bounds = getTileBounds(candidate, level);
    return (
      x >= bounds.left
      && x <= bounds.left + bounds.width
      && y >= bounds.top
      && y <= bounds.top + bounds.height
    );
  });
  return tile?.id ?? null;
}
