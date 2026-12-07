export function fitCanvasToViewport(viewportWidth, viewportHeight, logicalWidth, logicalHeight) {
  if (
    !Number.isFinite(viewportWidth)
    || !Number.isFinite(viewportHeight)
    || !Number.isFinite(logicalWidth)
    || !Number.isFinite(logicalHeight)
    || viewportWidth <= 0
    || viewportHeight <= 0
    || logicalWidth <= 0
    || logicalHeight <= 0
  ) {
    throw new RangeError("Canvas and viewport dimensions must be finite positive numbers.");
  }

  const scale = Math.min(viewportWidth / logicalWidth, viewportHeight / logicalHeight);

  return {
    scale,
    offsetX: (viewportWidth - logicalWidth * scale) / 2,
    offsetY: (viewportHeight - logicalHeight * scale) / 2,
  };
}
