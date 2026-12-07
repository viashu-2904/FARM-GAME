import { CAMPAIGN_LEVELS, TERRAIN } from "../levels/campaign.js";
import { recomputeIrrigationConnections } from "../simulation/placement.js";

/**
 * @typedef {"MENU" | "PLAYING" | "PAUSED" | "LEVEL_WON" | "LEVEL_LOST" | "CAMPAIGN_COMPLETE"} GamePhase
 * @typedef {"soil" | "fertile-soil" | "dry" | "water-source" | "irrigation-channel" | "boundary" | "obstacle"} TerrainType
 * @typedef {"planted" | "growing" | "mature" | "withered"} CropStatus
 * @typedef {"waiting" | "irrigated" | "insufficient-water" | "stored-moisture" | "mature" | "withered"} CropWaterStatus
 * @typedef {{ type: string, growthMs: number, droughtMs: number, status: CropStatus, waterStatus: CropWaterStatus }} Crop
 * @typedef {{ connected: boolean, waterPerSecond: number, baseTerrain: TerrainType }} Irrigation
 * @typedef {{ id: string, row: number, column: number, terrain: TerrainType, crop: Crop | null, irrigation: Irrigation | null }} Tile
 * @typedef {{ available: number, capacity: number }} WaterState
 * @typedef {{ elapsedMs: number, remainingMs: number }} TimerState
 * @typedef {{ elapsedMs: number, count: number }} HazardState
 * @typedef {{ message: string, remainingMs: number }} GameFeedback
 * @typedef {{ kind: "won" | "lost" | "campaign-complete", reason: string | null, score: number }} Outcome
 * @typedef {"START" | "PAUSE" | "RESUME" | "WIN" | "LOSE" | "ADVANCE" | "RETRY" | "RESTART" | "FEEDBACK"} GameStateEventType
 * @typedef {{ type: GameStateEventType, reason?: string, message?: string }} GameStateEvent
 * @typedef {object} GameState
 * @property {GamePhase} phase
 * @property {number} levelIndex
 * @property {{
 *   id: string,
 *   name: string,
 *   description: string,
 *   rows: number,
 *   columns: number,
 *   terrainMap: TerrainType[][],
 *   durationMs: number,
 *   targetScore: number,
 *   startingWater: number,
 *   waterCapacity: number,
 *   startingSeeds: number,
 *   seedCapacity: number,
 *   irrigation: { setupCost: number, waterPerSecond: number },
 *   hazard: { intervalMs: number, waterLoss: number }
 * }} level
 * @property {Tile[]} tiles
 * @property {WaterState} water
 * @property {{ available: number, capacity: number }} seeds
 * @property {TimerState} timer
 * @property {HazardState} hazards
 * @property {number} score
 * @property {Outcome | null} outcome
 * @property {GameFeedback | null} feedback
 */

export const GAME_PHASE = Object.freeze({
  MENU: "MENU",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  LEVEL_WON: "LEVEL_WON",
  LEVEL_LOST: "LEVEL_LOST",
  CAMPAIGN_COMPLETE: "CAMPAIGN_COMPLETE",
});

function createLevelState(levelIndex, phase) {
  const level = CAMPAIGN_LEVELS[levelIndex];
  if (!level) {
    throw new RangeError(`Unknown campaign level index: ${levelIndex}`);
  }

  const tiles = [];
  for (let row = 0; row < level.rows; row += 1) {
    for (let column = 0; column < level.columns; column += 1) {
      const terrain = level.terrainMap[row][column];
      tiles.push({
        id: `tile-${row}-${column}`,
        row,
        column,
        terrain,
        crop: null,
        irrigation: terrain === TERRAIN.IRRIGATION_CHANNEL
          ? {
            connected: false,
            waterPerSecond: level.irrigation.waterPerSecond,
            baseTerrain: TERRAIN.SOIL,
          }
          : null,
      });
    }
  }

  const connectedTiles = recomputeIrrigationConnections(tiles);
  return {
    phase,
    levelIndex,
    level,
    tiles: connectedTiles,
    water: {
      available: level.startingWater,
      capacity: level.waterCapacity,
    },
    seeds: {
      available: level.startingSeeds,
      capacity: level.seedCapacity,
    },
    timer: {
      elapsedMs: 0,
      remainingMs: level.durationMs,
    },
    hazards: {
      elapsedMs: 0,
      count: 0,
    },
    score: 0,
    outcome: null,
    feedback: null,
  };
}

export function createInitialGameState() {
  return createLevelState(0, GAME_PHASE.MENU);
}

/**
 * All phase changes go through this reducer. Illegal transitions preserve the
 * original state object so callers cannot accidentally skip a phase.
 * @param {GameState} state
 * @param {GameStateEvent} event
 * @returns {GameState}
 */
export function transitionGameState(state, event) {
  switch (event.type) {
    case "START":
      return state.phase === GAME_PHASE.MENU
        ? { ...state, phase: GAME_PHASE.PLAYING }
        : state;
    case "PAUSE":
      return state.phase === GAME_PHASE.PLAYING
        ? { ...state, phase: GAME_PHASE.PAUSED }
        : state;
    case "RESUME":
      return state.phase === GAME_PHASE.PAUSED
        ? { ...state, phase: GAME_PHASE.PLAYING }
        : state;
    case "WIN":
      return state.phase === GAME_PHASE.PLAYING
        ? {
          ...state,
          phase: GAME_PHASE.LEVEL_WON,
          outcome: { kind: "won", reason: null, score: state.score },
        }
        : state;
    case "LOSE":
      return state.phase === GAME_PHASE.PLAYING
        ? {
          ...state,
          phase: GAME_PHASE.LEVEL_LOST,
          outcome: { kind: "lost", reason: event.reason || "unknown", score: state.score },
        }
        : state;
    case "ADVANCE":
      if (state.phase !== GAME_PHASE.LEVEL_WON) {
        return state;
      }
      if (state.levelIndex + 1 >= CAMPAIGN_LEVELS.length) {
        return {
          ...state,
          phase: GAME_PHASE.CAMPAIGN_COMPLETE,
          outcome: { kind: "campaign-complete", reason: null, score: state.score },
        };
      }
      return createLevelState(state.levelIndex + 1, GAME_PHASE.PLAYING);
    case "RETRY":
      return state.phase === GAME_PHASE.LEVEL_LOST
        ? createLevelState(state.levelIndex, GAME_PHASE.PLAYING)
        : state;
    case "RESTART":
      return createLevelState(state.phase === GAME_PHASE.CAMPAIGN_COMPLETE ? 0 : state.levelIndex, GAME_PHASE.PLAYING);
    case "FEEDBACK":
      return state.phase === GAME_PHASE.PLAYING
        ? {
          ...state,
          feedback: { message: event.message || "Invalid placement.", remainingMs: 2000 },
        }
        : state;
    default:
      throw new TypeError(`Unknown game-state event: ${event.type}`);
  }
}
