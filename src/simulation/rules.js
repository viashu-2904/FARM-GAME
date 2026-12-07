import { GAME_PHASE, transitionGameState } from "../state/game-state.js";
import { TERRAIN } from "../levels/campaign.js";
import {
  DEFAULT_CROP_ID,
  getCropDefinition,
  isCropAvailable,
} from "../levels/crops.js";
import {
  canPlaceIrrigationChannel,
  canPlantOnTile,
  isCropConnectedToWater,
  recomputeIrrigationConnections,
} from "./placement.js";

/**
 * @typedef {"PLANT" | "IRRIGATE" | "HARVEST"} PlayerActionType
 * @typedef {{ type: PlayerActionType, tileId: string, cropId?: string | null }} PlayerAction
 */

const TILE_ACTIONS = new Set(["PLANT", "IRRIGATE", "HARVEST"]);

export function getCropPlacementError(state, tile, cropId) {
  if (!cropId) {
    return "Select a crop before planting.";
  }
  const definition = getCropDefinition(cropId);
  if (definition === null) {
    return "That crop is not recognized.";
  }
  if (!isCropAvailable(cropId, state.level.id)) {
    return `${definition.name} is not available in this level.`;
  }
  if (tile === null || tile === undefined) {
    return "That point is outside the farm grid.";
  }
  if (tile.crop !== null || tile.irrigation !== null) {
    return "That tile is occupied by a crop or irrigation channel.";
  }
  if (!canPlantOnTile(tile)) {
    return `Crops cannot be planted on ${tile.terrain} terrain.`;
  }
  if (state.seeds.available < definition.seedCost) {
    return `Not enough seeds to plant ${definition.name}.`;
  }
  return null;
}

export function getIrrigationPlacementError(state, tile) {
  if (tile === null || tile === undefined) {
    return "That point is outside the farm grid.";
  }
  if (tile.crop !== null || tile.irrigation !== null) {
    return "Irrigation channels need an empty tile.";
  }
  if (!canPlaceIrrigationChannel(tile)) {
    return `Channels cannot be placed on ${tile.terrain} terrain.`;
  }
  const cost = state.level.irrigation.setupCost;
  if (state.water.available < cost) {
    return `Not enough water to place a channel. Need ${cost.toFixed(1)} water; ${state.water.available.toFixed(1)} available.`;
  }
  return null;
}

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
    const cropId = action.cropId === undefined ? DEFAULT_CROP_ID : action.cropId;
    const placementError = getCropPlacementError(state, tile, cropId);
    if (placementError !== null) {
      return transitionGameState(state, {
        type: "FEEDBACK",
        message: placementError,
      });
    }

    const cropDefinition = getCropDefinition(cropId);
    const tiles = state.tiles.slice();
    tiles[tileIndex] = {
      ...tile,
      crop: {
        type: cropDefinition.id,
        growthMs: 0,
        droughtMs: 0,
      },
    };
    return {
      ...state,
      tiles,
      seeds: {
        ...state.seeds,
        available: state.seeds.available - cropDefinition.seedCost,
      },
      feedback: null,
    };
  }

  if (action.type === "IRRIGATE") {
    const placementError = getIrrigationPlacementError(state, tile);
    if (placementError !== null) {
      return transitionGameState(state, {
        type: "FEEDBACK",
        message: placementError,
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
  const cropDefinition = getCropDefinition(tile.crop.type);
  if (cropDefinition === null) {
    throw new RangeError(`Unknown planted crop: ${tile.crop.type}`);
  }
  if (tile.crop.growthMs < cropDefinition.growthDurationMs) {
    return transitionGameState(state, {
      type: "FEEDBACK",
      message: "That crop is not ripe yet.",
    });
  }

  if (action.type === "HARVEST") {
    const tiles = state.tiles.slice();
    const score = state.score + cropDefinition.scoreValue;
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
  let waterAvailable = Math.max(
    0,
    state.water.available - irrigationUse - waterLostToHazards,
  );
  const cropWork = state.tiles.map((tile) => {
    if (tile.crop === null) {
      return null;
    }
    const definition = getCropDefinition(tile.crop.type);
    if (definition === null) {
      throw new RangeError(`Unknown planted crop: ${tile.crop.type}`);
    }
    const growthMs = Math.min(
      elapsedMs,
      Math.max(0, definition.growthDurationMs - tile.crop.growthMs),
    );
    const connected = isCropConnectedToWater(tile, state.tiles);
    const waterRate = definition.waterPerGrowthCycle / definition.growthDurationMs;
    return {
      definition,
      growthMs,
      connected,
      waterDemand: connected ? growthMs * waterRate : 0,
    };
  });
  const totalCropWaterDemand = cropWork.reduce(
    (total, work) => total + (work?.waterDemand || 0),
    0,
  );
  const cropWaterUsed = Math.min(waterAvailable, totalCropWaterDemand);
  const wateringRatio = totalCropWaterDemand > 0
    ? cropWaterUsed / totalCropWaterDemand
    : 0;
  waterAvailable -= cropWaterUsed;
  const tiles = state.tiles.map((tile, index) => {
    const work = cropWork[index];
    if (tile.crop === null || work === null) {
      return tile;
    }

    const wateredGrowthMs = work.connected ? work.growthMs * wateringRatio : 0;
    const dryGrowthWindowMs = work.growthMs - wateredGrowthMs;
    const droughtGrowthMs = wateredGrowthMs > 0
      ? Math.min(dryGrowthWindowMs, work.definition.droughtToleranceMs)
      : Math.min(
        work.growthMs,
        Math.max(0, work.definition.droughtToleranceMs - tile.crop.droughtMs),
      );
    const droughtMs = wateredGrowthMs > 0
      ? Math.min(work.definition.droughtToleranceMs, dryGrowthWindowMs)
      : Math.min(
        work.definition.droughtToleranceMs,
        tile.crop.droughtMs + work.growthMs,
      );
    return {
      ...tile,
      crop: {
        ...tile.crop,
        growthMs: Math.min(
          work.definition.growthDurationMs,
          tile.crop.growthMs + wateredGrowthMs + droughtGrowthMs,
        ),
        droughtMs,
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
