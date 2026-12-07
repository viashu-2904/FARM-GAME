import { getTileAtPointer, createTileAction } from "./src/input/controls.js";
import { renderGame } from "./src/rendering/canvas-renderer.js";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "./src/rendering/board-layout.js";
import { fitCanvasToViewport } from "./src/rendering/fit-canvas.js";
import { advanceSimulation, applyPlayerAction } from "./src/simulation/rules.js";
import { createInitialGameState, GAME_PHASE, transitionGameState } from "./src/state/game-state.js";
import { updateHud } from "./src/ui/hud.js";

const FIXED_STEP_MS = 50;
const MAX_FRAME_DELTA_MS = 250;
const MAX_PIXEL_RATIO = 3;
const canvas = document.querySelector("#game-canvas");
const context = canvas?.getContext("2d");
const elements = {
  status: document.querySelector("#game-status"),
  instructions: document.querySelector("#game-instructions"),
  primary: document.querySelector("#primary-control"),
  pause: document.querySelector("#pause-control"),
  restart: document.querySelector("#restart-control"),
  debug: document.querySelector("#debug-control"),
  tools: [...document.querySelectorAll("[data-tool]")],
};

if (
  !canvas
  || !context
  || Object.values(elements).some((element) => element === null)
) {
  throw new Error("Farm Tactician requires its Canvas and application controls.");
}

const eventController = new AbortController();
const resizeObserver = new ResizeObserver(resizeCanvas);
let state = createInitialGameState();
let selectedTool = "plant";
let viewport = null;
let animationFrameId = 0;
let lastTimestamp = null;
let accumulator = 0;
let lastHudSignature = "";
let debugOverlay = false;

function refreshHud() {
  const signature = [
    state.phase,
    state.levelIndex,
    state.score,
    Math.ceil(state.timer.remainingMs / 1000),
    state.water.available.toFixed(1),
    state.feedback?.message || "",
    selectedTool,
    debugOverlay,
  ].join("|");
  if (signature === lastHudSignature) {
    return;
  }

  lastHudSignature = signature;
  updateHud(state, selectedTool, elements, debugOverlay);
}

function setGameState(nextState) {
  if (nextState === state) {
    return;
  }

  const phaseChanged = state.phase !== nextState.phase;
  state = nextState;
  if (phaseChanged) {
    accumulator = 0;
  }
  refreshHud();
}

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  if (bounds.width <= 0 || bounds.height <= 0) {
    return;
  }

  const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  const backingWidth = Math.round(bounds.width * pixelRatio);
  const backingHeight = Math.round(bounds.height * pixelRatio);

  if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
    canvas.width = backingWidth;
    canvas.height = backingHeight;
  }

  viewport = {
    ...fitCanvasToViewport(bounds.width, bounds.height, LOGICAL_WIDTH, LOGICAL_HEIGHT),
    pixelRatio,
    backingWidth,
    backingHeight,
  };
}

function frame(timestamp) {
  const frameDelta = lastTimestamp === null
    ? 0
    : Math.min(Math.max(timestamp - lastTimestamp, 0), MAX_FRAME_DELTA_MS);
  lastTimestamp = timestamp;

  if (state.phase === GAME_PHASE.PLAYING) {
    accumulator += frameDelta;
    while (accumulator >= FIXED_STEP_MS && state.phase === GAME_PHASE.PLAYING) {
      accumulator -= FIXED_STEP_MS;
      setGameState(advanceSimulation(state, FIXED_STEP_MS));
    }
  } else {
    accumulator = 0;
  }

  if (viewport) {
    renderGame(context, state, viewport, debugOverlay);
  }
  animationFrameId = window.requestAnimationFrame(frame);
}

function handlePrimaryControl() {
  const eventByPhase = {
    [GAME_PHASE.MENU]: "START",
    [GAME_PHASE.PAUSED]: "RESUME",
    [GAME_PHASE.LEVEL_WON]: "ADVANCE",
    [GAME_PHASE.LEVEL_LOST]: "RETRY",
    [GAME_PHASE.CAMPAIGN_COMPLETE]: "RESTART",
  };
  const type = eventByPhase[state.phase];
  if (type) {
    setGameState(transitionGameState(state, { type }));
  }
}

function handlePointerDown(event) {
  if (state.phase !== GAME_PHASE.PLAYING) {
    return;
  }

  const tileId = getTileAtPointer(
    canvas,
    event.clientX,
    event.clientY,
    state.level,
    state.tiles,
  );
  if (tileId === null) {
    setGameState(transitionGameState(state, {
      type: "FEEDBACK",
      message: "That point is outside the farm grid.",
    }));
    return;
  }

  const action = createTileAction(selectedTool, tileId);
  if (action) {
    setGameState(applyPlayerAction(state, action));
  }
}

function handleKeyDown(event) {
  if (event.repeat) {
    return;
  }

  const key = event.key.toLowerCase();
  if (key === "d") {
    event.preventDefault();
    debugOverlay = !debugOverlay;
    refreshHud();
    return;
  }

  if (key === "p" && [GAME_PHASE.PLAYING, GAME_PHASE.PAUSED].includes(state.phase)) {
    event.preventDefault();
    setGameState(transitionGameState(state, {
      type: state.phase === GAME_PHASE.PLAYING ? "PAUSE" : "RESUME",
    }));
    return;
  }

  if (key === "r" && state.phase !== GAME_PHASE.MENU) {
    event.preventDefault();
    setGameState(transitionGameState(state, { type: "RESTART" }));
    return;
  }

  const toolIndex = Number(key) - 1;
  if (state.phase === GAME_PHASE.PLAYING && toolIndex >= 0 && toolIndex < elements.tools.length) {
    event.preventDefault();
    selectedTool = elements.tools[toolIndex].dataset.tool;
    refreshHud();
  }
}

elements.primary.addEventListener("click", handlePrimaryControl, {
  signal: eventController.signal,
});
elements.pause.addEventListener("click", () => {
  const type = state.phase === GAME_PHASE.PAUSED ? "RESUME" : "PAUSE";
  setGameState(transitionGameState(state, { type }));
}, { signal: eventController.signal });
elements.restart.addEventListener("click", () => {
  setGameState(transitionGameState(state, { type: "RESTART" }));
}, { signal: eventController.signal });
elements.debug.addEventListener("click", () => {
  debugOverlay = !debugOverlay;
  refreshHud();
}, { signal: eventController.signal });
for (const button of elements.tools) {
  button.addEventListener("click", () => {
    if (state.phase === GAME_PHASE.PLAYING) {
      selectedTool = button.dataset.tool;
      refreshHud();
    }
  }, { signal: eventController.signal });
}
canvas.addEventListener("pointerdown", handlePointerDown, {
  signal: eventController.signal,
});
window.addEventListener("keydown", handleKeyDown, { signal: eventController.signal });
window.addEventListener("resize", resizeCanvas, { signal: eventController.signal });
window.addEventListener("pagehide", cleanup, {
  once: true,
  signal: eventController.signal,
});
resizeObserver.observe(canvas);
resizeCanvas();
refreshHud();
animationFrameId = window.requestAnimationFrame(frame);

function cleanup() {
  window.cancelAnimationFrame(animationFrameId);
  resizeObserver.disconnect();
  eventController.abort();
}
