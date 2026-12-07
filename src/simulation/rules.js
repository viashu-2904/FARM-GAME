import { GAME_PHASE, transitionGameState } from "../state/game-state.js";
import { TERRAIN } from "../levels/campaign.js";
import {
  canPlaceIrrigationChannel,
  canPlantOnTile,
  isCropConnectedToWater,
  recomputeIrrigationConnections,
} from "./placement.js";

/**
 * @typedef {"PLANT" | "IRRIGATE" | "HARVEST"} PlayerActionType
 * @typedef {{ type: PlayerActionType, tileId: string }} PlayerAction
 */

const TILE_ACTIONS = new Set(["PLANT", "IRRIGATE", "HARVEST"]);

/**
 * Apply one player command. Commands outside PLAYING, on invalid tiles, or
 * against unmet tile requirements are ignored without changing the state.
 * @param {import("../state/game-state.js").GameState} state
 * @param {PlayerAction} action
 */
export function applyPlayerAction(state, action) {
  if (state.phase !== GAME_PHASE.PLAYING || !TILE_ACTIONS.has(action.type)) {
    return state;
  }

  const tileIndex = state.tiles.findIndex((tile) => tile.id === action.tileId);
  if (tileIndex === -1) {
    return transitionGameState(state, {
      type: "FEEDBACK",
      message: "That point is outside the farm grid.",
    });
  }

  const tile = state.tiles[tileIndex];

  if (action.type === "PLANT") {
    if (tile.crop !== null || tile.irrigation !== null) {
      return transitionGameState(state, {
        type: "FEEDBACK",
        message: "That tile is occupied by a crop or irrigation channel.",
      });
    }
    if (!canPlantOnTile(tile)) {
      return transitionGameState(state, {
        type: "FEEDBACK",
        message: `Crops cannot be planted on ${tile.terrain} terrain.`,
      });
    }

    const tiles = state.tiles.slice();
    tiles[tileIndex] = {
      ...tile,
      crop: {
        type: state.level.crop.type,
        growthMs: 0,
        requiredGrowthMs: state.level.crop.growthMs,
        scoreValue: state.level.crop.scoreValue,
      },
    };
    return { ...state, tiles, feedback: null };
  }

  if (action.type === "IRRIGATE") {
    if (tile.crop !== null || tile.irrigation !== null) {
      return transitionGameState(state, {
        type: "FEEDBACK",
        message: "Irrigation channels need an empty tile.",
      });
    }
    if (!canPlaceIrrigationChannel(tile)) {
      return transitionGameState(state, {
        type: "FEEDBACK",
        message: `Channels cannot be placed on ${tile.terrain} terrain.`,
      });
    }
    if (state.water.available < state.level.irrigation.setupCost) {
      return transitionGameState(state, {
        type: "FEEDBACK",
        message: "Not enough water to build an irrigation channel.",
      });
    }

    const tiles = state.tiles.slice();
    tiles[tileIndex] = {
      ...tile,
      terrain: TERRAIN.IRRIGATION_CHANNEL,
      irrigation: {
        connected: false,
        waterPerSecond: state.level.irrigation.waterPerSecond,
      },
    };
    const connectedTiles = recomputeIrrigationConnections(tiles);
    const placedChannel = connectedTiles[tileIndex];
    return {
      ...state,
      tiles: connectedTiles,
      water: {
        ...state.water,
        available: state.water.available - state.level.irrigation.setupCost,
      },
      feedback: {
        message: placedChannel.irrigation.connected
          ? "Channel placed and connected to the water source."
          : "Channel placed. Extend it to a water source to irrigate crops.",
        remainingMs: 2000,
      },
    };
  }

  if (tile.crop === null) {
    return transitionGameState(state, {
      type: "FEEDBACK",
      message: "There is no crop on that tile to harvest.",
    });
  }
  if (tile.crop.growthMs < tile.crop.requiredGrowthMs) {
    return transitionGameState(state, {
      type: "FEEDBACK",
      message: "That crop is not ripe yet.",
    });
  }

  if (action.type === "HARVEST") {
    const tiles = state.tiles.slice();
    const score = state.score + tile.crop.scoreValue;
    tiles[tileIndex] = { ...tile, crop: null };
    const nextState = { ...state, tiles, score, feedback: null };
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
      tile.irrigation !== null && tile.irrigation.connected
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
      || !isCropConnectedToWater(tile, state.tiles)
      || waterAvailable <= 0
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
  const feedbackRemainingMs = state.feedback === null
    ? 0
    : state.feedback.remainingMs - elapsedMs;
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
    feedback: feedbackRemainingMs > 0
      ? { ...state.feedback, remainingMs: feedbackRemainingMs }
      : null,
  };

  return remainingMs <= 0
    ? transitionGameState(nextState, { type: "LOSE", reason: "time" })
    : nextState;
}
