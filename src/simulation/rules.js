import {
  GAME_PHASE,
  isLevelObjectiveComplete,
  transitionGameState,
} from "../state/game-state.js";
import { TERRAIN } from "../levels/campaign.js";
import {
  DEFAULT_CROP_ID,
  getCropDefinition,
  isCropAvailable,
} from "../levels/crops.js";
import {
  canPlaceIrrigationChannel,
  canPlantOnTile,
  findIrrigationRoute,
  getOrthogonalNeighbors,
  isCropConnectedToWater,
  recomputeIrrigationConnections,
} from "./placement.js";
import { applyGeometryPhase } from "./geometry.js";

/**
 * @typedef {"PLANT" | "IRRIGATE" | "IRRIGATE_ROUTE" | "REMOVE_IRRIGATION" | "HARVEST"} PlayerActionType
 * @typedef {{ type: PlayerActionType, tileId: string, cropId?: string | null }} PlayerAction
 */

const TILE_ACTIONS = new Set([
  "PLANT",
  "IRRIGATE",
  "IRRIGATE_ROUTE",
  "REMOVE_IRRIGATION",
  "HARVEST",
]);

function getResourceFailureReason(state) {
  const hasViableCrop = state.tiles.some((tile) => (
    tile.crop !== null && tile.crop.status !== "withered"
  ));
  if (hasViableCrop || state.seeds.available > 0) {
    return null;
  }

  return state.water.available <= 0 ? "resources" : "seeds";
}

export function getCropPlacementError(state, tile, cropId) {
  if (tile === null || tile === undefined) {
    return "That point is outside the farm grid.";
  }
  if (tile.crop !== null) {
    return getCropStatusMessage(state, tile);
  }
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
  if (tile.irrigation !== null) {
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

/**
 * @param {import("../state/game-state.js").GameState} state
 * @param {import("../state/game-state.js").GameState["tiles"][number]} tile
 */
export function getCropStatusMessage(state, tile) {
  if (tile?.crop === null || tile?.crop === undefined) {
    return null;
  }
  const crop = tile.crop;
  const definition = getCropDefinition(crop.type);
  if (definition === null) {
    throw new RangeError(`Unknown planted crop: ${crop.type}`);
  }
  if (crop.status === "mature") {
    return `${definition.name} is ripe. Harvest it for ${definition.scoreValue} points.`;
  }
  if (crop.status === "withered") {
    return `${definition.name} withered from drought. Use Harvest to clear it; it has no yield.`;
  }
  if (crop.status === "planted") {
    return isCropConnectedToWater(tile, state.tiles)
      ? `${definition.name} is planted and waiting for its first growth tick.`
      : `${definition.name} is planted but has no irrigation connection. Connect a channel to keep it growing.`;
  }
  const droughtRemaining = Math.max(0, definition.droughtToleranceMs - crop.droughtMs);
  if (crop.waterStatus === "insufficient-water") {
    return `${definition.name} has insufficient water after channel upkeep and is drawing on stored moisture; ${(
      droughtRemaining / 1000
    ).toFixed(1)}s drought tolerance remains.`;
  }
  if (crop.waterStatus === "stored-moisture") {
    const remainingMs = Math.max(0, definition.droughtToleranceMs - crop.droughtMs);
    return `${definition.name} has no connected channel and is using stored moisture; ${(
      remainingMs / 1000
    ).toFixed(1)}s drought tolerance remains.`;
  }
  return `${definition.name} is growing with sufficient irrigation.`;
}

export function getIrrigationPlacementPlan(state, tileId, pattern = "single") {
  const tile = state.tiles.find((candidate) => candidate.id === tileId);
  if (tile === null || tile === undefined) {
    return {
      tileIds: [],
      waterCost: 0,
      error: "That point is outside the farm grid.",
    };
  }
  if (tile.crop !== null || tile.irrigation !== null) {
    return {
      tileIds: [],
      waterCost: 0,
      error: "Irrigation channels need an empty tile.",
    };
  }
  if (!canPlaceIrrigationChannel(tile)) {
    return {
      tileIds: [],
      waterCost: 0,
      error: `Channels cannot be placed on ${tile.terrain} terrain.`,
    };
  }

  let tileIds;
  if (pattern === "single") {
    tileIds = [tile.id];
  } else if (pattern === "route") {
    tileIds = findIrrigationRoute(state.tiles, tile.id);
    if (tileIds === null) {
      return {
        tileIds: [],
        waterCost: 0,
        error: "No legal orthogonal route connects this tile to the water network.",
      };
    }
  } else {
    throw new RangeError(`Unknown irrigation pattern: ${pattern}`);
  }

  const waterCost = tileIds.length * state.level.difficulty.irrigationSetupCost;
  const connected = pattern === "route" || getOrthogonalNeighbors(tile, state.tiles).some(
    (neighbor) => neighbor.terrain === TERRAIN.WATER_SOURCE
      || (
        neighbor.terrain === TERRAIN.IRRIGATION_CHANNEL
        && neighbor.irrigation?.connected === true
      ),
  );
  if (state.water.available < waterCost) {
    return {
      tileIds,
      waterCost,
      connected,
      error: `Not enough water for this irrigation pattern. Need ${waterCost.toFixed(1)} water; ${state.water.available.toFixed(1)} available.`,
    };
  }
  return { tileIds, waterCost, connected, error: null };
}

export function getIrrigationPlacementError(state, tile) {
  return getIrrigationPlacementPlan(state, tile?.id, "single").error;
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
        status: "planted",
        waterStatus: "waiting",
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

  if (action.type === "IRRIGATE" || action.type === "IRRIGATE_ROUTE") {
    const pattern = action.type === "IRRIGATE_ROUTE" ? "route" : "single";
    const plan = getIrrigationPlacementPlan(state, tile.id, pattern);
    if (plan.error !== null) {
      return transitionGameState(state, {
        type: "FEEDBACK",
        message: plan.error,
      });
    }

    const plannedTiles = new Set(plan.tileIds);
    const tiles = state.tiles.map((candidate) => (
      plannedTiles.has(candidate.id)
        ? {
          ...candidate,
          terrain: TERRAIN.IRRIGATION_CHANNEL,
          irrigation: {
            connected: false,
            waterPerSecond: state.level.difficulty.channelWaterPerSecond,
            baseTerrain: candidate.terrain,
          },
        }
        : candidate
    ));
    const connectedTiles = recomputeIrrigationConnections(tiles);
    const placedChannels = plan.tileIds
      .map((id) => connectedTiles.find((candidate) => candidate.id === id));
    const connected = placedChannels.every((channel) => channel.irrigation.connected);
    const routeDescription = pattern === "route"
      ? `Route placed across ${plan.tileIds.length} tile${plan.tileIds.length === 1 ? "" : "s"}.`
      : "Channel placed.";
    return {
      ...state,
      tiles: connectedTiles,
      water: {
        ...state.water,
        available: state.water.available - plan.waterCost,
      },
      feedback: {
        message: connected
          ? `${routeDescription} Connected to the water source.`
          : `${routeDescription} Extend it to a water source to irrigate crops.`,
        remainingMs: 2000,
      },
    };
  }

  if (action.type === "REMOVE_IRRIGATION") {
    if (tile.terrain !== TERRAIN.IRRIGATION_CHANNEL || tile.irrigation === null) {
      return transitionGameState(state, {
        type: "FEEDBACK",
        message: "There is no irrigation channel on that tile.",
      });
    }

    const tiles = state.tiles.slice();
    tiles[tileIndex] = {
      ...tile,
      terrain: tile.irrigation.baseTerrain,
      irrigation: null,
      geometryBlocked: false,
    };
    return {
      ...state,
      tiles: applyGeometryPhase(tiles, state.level, state.geometry.phaseIndex),
      feedback: {
        message: "Channel removed. No setup water is refunded.",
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
  if (tile.crop.status === "withered") {
    const tiles = state.tiles.slice();
    tiles[tileIndex] = { ...tile, crop: null };
    return {
      ...state,
      tiles: applyGeometryPhase(tiles, state.level, state.geometry.phaseIndex),
      feedback: {
        message: `${cropDefinition.name} withered crop cleared. No yield was earned.`,
        remainingMs: 2500,
      },
    };
  }

  if (tile.crop.status !== "mature") {
    return transitionGameState(state, {
      type: "FEEDBACK",
      message: getCropStatusMessage(state, tile),
    });
  }

  const tiles = state.tiles.slice();
  const score = state.score + cropDefinition.scoreValue;
  tiles[tileIndex] = { ...tile, crop: null };
  const nextState = {
    ...state,
    tiles: applyGeometryPhase(tiles, state.level, state.geometry.phaseIndex),
    score,
    harvestedCrops: {
      ...state.harvestedCrops,
      [cropDefinition.id]: (state.harvestedCrops[cropDefinition.id] || 0) + 1,
    },
    harvestedTiles: {
      ...state.harvestedTiles,
      [tile.id]: (state.harvestedTiles[tile.id] || 0) + 1,
    },
    feedback: {
      message: `Harvested ${cropDefinition.name}: +${cropDefinition.scoreValue} points. Plot cleared.`,
      remainingMs: 2500,
    },
  };
  return isLevelObjectiveComplete(nextState)
    ? transitionGameState(nextState, { type: "WIN" })
    : nextState;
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

  const elapsedMs = state.level.timer.enabled
    ? Math.min(deltaMs, state.timer.remainingMs)
    : deltaMs;
  const geometryShift = state.level.geometryShift;
  const geometryElapsedMs = geometryShift === null
    ? 0
    : state.geometry.elapsedMs + elapsedMs;
  const shiftsThisStep = geometryShift === null
    ? 0
    : Math.floor(geometryElapsedMs / geometryShift.intervalMs);
  let geometryPhaseIndex = state.geometry.phaseIndex;
  for (let shift = 0; shift < shiftsThisStep; shift += 1) {
    geometryPhaseIndex = (geometryPhaseIndex + 1) % geometryShift.phases.length;
  }
  const tilesAtStep = shiftsThisStep > 0
    ? applyGeometryPhase(state.tiles, state.level, geometryPhaseIndex)
    : state.tiles;
  const irrigationUse = tilesAtStep.reduce(
    (total, tile) => total + (
      tile.irrigation !== null && tile.irrigation.connected
        ? tile.irrigation.waterPerSecond * elapsedMs / 1000
        : 0
    ),
    0,
  );
  const hazardElapsedMs = state.hazards.elapsedMs + elapsedMs;
  const hazardsThisStep = Math.floor(
    hazardElapsedMs / state.level.difficulty.hazardIntervalMs,
  );
  const waterLostToHazards = hazardsThisStep * state.level.difficulty.hazardWaterLoss;
  let waterAvailable = Math.max(
    0,
    state.water.available - irrigationUse - waterLostToHazards,
  );
  const cropWork = tilesAtStep.map((tile) => {
    if (
      tile.crop === null
      || tile.crop.status === "mature"
      || tile.crop.status === "withered"
    ) {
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
    const connected = isCropConnectedToWater(tile, tilesAtStep);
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
  const tiles = tilesAtStep.map((tile, index) => {
    const work = cropWork[index];
    if (tile.crop === null || work === null) {
      return tile;
    }

    const wateredGrowthMs = work.connected ? work.growthMs * wateringRatio : 0;
    const dryGrowthMs = work.growthMs - wateredGrowthMs;
    const fullyWatered = work.connected && wateringRatio >= 1;
    const droughtMs = fullyWatered
      ? 0
      : Math.min(work.definition.droughtToleranceMs, tile.crop.droughtMs + dryGrowthMs);
    const droughtGrowthMs = Math.min(
      dryGrowthMs,
      Math.max(0, work.definition.droughtToleranceMs - tile.crop.droughtMs),
    );
    const growthMs = Math.min(
      work.definition.growthDurationMs,
      tile.crop.growthMs + wateredGrowthMs + droughtGrowthMs,
    );
    const mature = growthMs >= work.definition.growthDurationMs;
    const withered = !mature
      && !fullyWatered
      && droughtMs >= work.definition.droughtToleranceMs;
    return {
      ...tile,
      crop: {
        ...tile.crop,
        growthMs,
        droughtMs,
        status: mature ? "mature" : withered ? "withered" : growthMs > 0 ? "growing" : "planted",
        waterStatus: mature
          ? "mature"
          : withered
            ? "withered"
            : fullyWatered
              ? "irrigated"
              : work.connected
                ? "insufficient-water"
                : "stored-moisture",
      },
    };
  });
  const remainingMs = state.level.timer.enabled
    ? state.timer.remainingMs - elapsedMs
    : 0;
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
      elapsedMs: hazardElapsedMs
        - hazardsThisStep * state.level.difficulty.hazardIntervalMs,
      count: state.hazards.count + hazardsThisStep,
    },
    geometry: geometryShift === null
      ? state.geometry
      : {
        elapsedMs: geometryElapsedMs - shiftsThisStep * geometryShift.intervalMs,
        phaseIndex: geometryPhaseIndex,
        shiftCount: state.geometry.shiftCount + shiftsThisStep,
      },
    feedback: feedbackRemainingMs > 0
      ? { ...state.feedback, remainingMs: feedbackRemainingMs }
      : null,
  };

  if (state.level.timer.enabled && remainingMs <= 0) {
    return transitionGameState(nextState, { type: "LOSE", reason: "time" });
  }
  const resourceFailureReason = getResourceFailureReason(nextState);
  return resourceFailureReason === null
    ? nextState
    : transitionGameState(nextState, {
      type: "LOSE",
      reason: resourceFailureReason,
    });
}
