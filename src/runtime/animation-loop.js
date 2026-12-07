export function createAnimationLoop(
  onFrame,
  {
    requestFrame = (callback) => globalThis.requestAnimationFrame(callback),
    cancelFrame = (frameId) => globalThis.cancelAnimationFrame(frameId),
    maxDeltaMs = 250,
  } = {},
) {
  if (typeof onFrame !== "function") {
    throw new TypeError("Animation loop requires a frame callback.");
  }
  if (!Number.isFinite(maxDeltaMs) || maxDeltaMs <= 0) {
    throw new RangeError("Animation loop delta cap must be a positive finite number.");
  }

  let running = false;
  let frameId = null;
  let lastTimestamp = null;

  function tick(timestamp) {
    frameId = null;
    if (!running) {
      return;
    }

    const deltaMs = lastTimestamp === null
      ? 0
      : Math.min(Math.max(timestamp - lastTimestamp, 0), maxDeltaMs);
    lastTimestamp = timestamp;
    onFrame(timestamp, deltaMs);

    if (running && frameId === null) {
      frameId = requestFrame(tick);
    }
  }

  return {
    start() {
      if (running) {
        return false;
      }
      running = true;
      lastTimestamp = null;
      frameId = requestFrame(tick);
      return true;
    },
    stop() {
      if (!running) {
        return false;
      }
      running = false;
      if (frameId !== null) {
        cancelFrame(frameId);
        frameId = null;
      }
      lastTimestamp = null;
      return true;
    },
    resetClock() {
      lastTimestamp = null;
    },
    get running() {
      return running;
    },
  };
}
