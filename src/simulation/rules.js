import { GAME_PHASE, transitionGameState } from "../state/game-state.js";

const TILE_ACTIONS = new Set(["PLANT", "IRRIGATE", "HARVEST"]);

/**
 * Apply one player command. Commands outside PLAYING, on invalid tiles, or
 * against unmet tile requirements are ignored without changing the state.
 * @param {import("../state/game-state.js").GameState} state
 * @param {{ type: string, tileId: string }} action
 */
export function applyPlayerAction(state, action) {
  if (state.phase !== GAME_PHASE.PLAYING || !TILE_ACTIONS.has(action.type)) {
    return state;
  }

  const tileIndex = state.tiles.findIndex((tile) => tile.id === action.tileId);
  if (tileIndex === -1) {
    return state;
  }

  const tile = state.tiles[tileIndex];
  const tiles = state.tiles.slice();

  if (action.type === "PLANT" && tile.terrain === "soil" && tile.crop === null) {
    tiles[tileIndex] = {
      ...tile,
      crop: {
        type: state.level.crop.type,
        growthMs: 0,
        requiredGrowthMs: state.level.crop.growthMs,
        scoreValue: state.level.crop.scoreValue,
      },
    };
    return { ...state, tiles };
  }

  if (
    action.type === "IRRIGATE"
    && tile.crop !== null
    && !tile.irrigation.connected
    && state.water.available >= state.level.irrigation.setupCost
  ) {
    tiles[tileIndex] = {
      ...tile,
      irrigation: { ...tile.irrigation, connected: true },
    };
    return {
      ...state,
      tiles,
      water: {
        ...state.water,
        available: state.water.available - state.level.irrigation.setupCost,
      },
    };
  }

  if (
    action.type === "HARVEST"
    && tile.crop !== null
    && tile.crop.growthMs >= tile.crop.requiredGrowthMs
  ) {
    const score = state.score + tile.crop.scoreValue;
    tiles[tileIndex] = { ...tile, crop: null, irrigation: { ...tile.irrigation, connected: false } };
    const nextState = { ...state, tiles, score };
    return score >= state.level.targetScore
      ? transitionGameState(nextState, { type: "WIN" })
      : nextState;
  }

  return state;
}

/**
 * Deterministic simulation step. The game loop supplies fixed 50ms steps;
 * timers, irrigation usage, crop growth, and hazards advance only here.
 * @param {import("../state/game-state.js").GameState} state
 * @param {number} deltaMs
 */
export function advanceSimulation(state, deltaMs) {
  if (state.phase !== GAME_PHASE.PLAYING) {
    return state;
  }
  if (!Number.isFinite(deltaMs) || deltaMs < 0) {
    throw new RangeError("Simulation delta must be a finite non-negative number.");
  }
  if (deltaMs === 0) {
    return state;
  }

  const elapsedMs = Math.min(deltaMs, state.timer.remainingMs);
  const irrigationUse = state.tiles.reduce(
    (total, tile) => total + (
      tile.crop !== null && tile.irrigation.connected
        ? tile.irrigation.waterPerSecond * elapsedMs / 1000
        : 0
    ),
    0,
  );
  const hazardElapsedMs = state.hazards.elapsedMs + elapsedMs;
  const hazardsThisStep = Math.floor(hazardElapsedMs / state.level.hazard.intervalMs);
  const waterLostToHazards = hazardsThisStep * state.level.hazard.waterLoss;
  const waterAvailable = Math.max(
    0,
    state.water.available - irrigationUse - waterLostToHazards,
  );
  const tiles = state.tiles.map((tile) => {
    if (
      tile.crop === null
      || !tile.irrigation.connected
      || (state.water.available <= 0 && waterAvailable <= 0)
    ) {
      return tile;
    }
    return {
      ...tile,
      crop: {
        ...tile.crop,
        growthMs: Math.min(tile.crop.requiredGrowthMs, tile.crop.growthMs + elapsedMs),
      },
    };
  });
  const remainingMs = state.timer.remainingMs - elapsedMs;
  const nextState = {
    ...state,
    tiles,
    water: { ...state.water, available: waterAvailable },
    timer: {
      elapsedMs: state.timer.elapsedMs + elapsedMs,
      remainingMs,
    },
    hazards: {
      elapsedMs: hazardElapsedMs - hazardsThisStep * state.level.hazard.intervalMs,
      count: state.hazards.count + hazardsThisStep,
    },
  };

  return remainingMs <= 0
    ? transitionGameState(nextState, { type: "LOSE", reason: "time" })
    : nextState;
}
