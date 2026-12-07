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
  if (
    !Number.isInteger(tile.row)
    || !Number.isInteger(tile.column)
    || tile.row < 0
    || tile.row >= level.rows
    || tile.column < 0
    || tile.column >= level.columns
  ) {
    return null;
  }

  const board = getBoardBounds(level);
  return {
    left: board.left + tile.column * (TILE_SIZE + TILE_GAP),
    top: board.top + tile.row * (TILE_SIZE + TILE_GAP),
    width: TILE_SIZE,
    height: TILE_SIZE,
  };
}

export function gridToCanvas(row, column, level) {
  if (
    !Number.isInteger(row)
    || !Number.isInteger(column)
    || row < 0
    || row >= level.rows
    || column < 0
    || column >= level.columns
  ) {
    return null;
  }

  const bounds = getTileBounds({ row, column }, level);
  return {
    x: bounds.left + bounds.width / 2,
    y: bounds.top + bounds.height / 2,
  };
}

export function canvasToGrid(x, y, level) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }

  const board = getBoardBounds(level);
  const relativeX = x - board.left;
  const relativeY = y - board.top;
  if (
    relativeX < 0
    || relativeY < 0
    || relativeX >= board.width
    || relativeY >= board.height
  ) {
    return null;
  }

  const column = Math.floor(relativeX / (TILE_SIZE + TILE_GAP));
  const row = Math.floor(relativeY / (TILE_SIZE + TILE_GAP));
  if (
    column >= level.columns
    || row >= level.rows
    || relativeX % (TILE_SIZE + TILE_GAP) >= TILE_SIZE
    || relativeY % (TILE_SIZE + TILE_GAP) >= TILE_SIZE
  ) {
    return null;
  }

  return { row, column };
}

