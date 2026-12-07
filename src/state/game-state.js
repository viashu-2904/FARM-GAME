import { CAMPAIGN_LEVELS } from "../levels/campaign.js";

/**
 * @typedef {"MENU" | "PLAYING" | "PAUSED" | "LEVEL_WON" | "LEVEL_LOST" | "CAMPAIGN_COMPLETE"} GamePhase
 * @typedef {"soil" | "pond"} TerrainType
 * @typedef {{ type: string, growthMs: number, requiredGrowthMs: number, scoreValue: number }} Crop
 * @typedef {{ connected: boolean, waterPerSecond: number }} Irrigation
 * @typedef {{ id: string, row: number, column: number, terrain: TerrainType, crop: Crop | null, irrigation: Irrigation }} Tile
 * @typedef {{ available: number, capacity: number }} WaterState
 * @typedef {{ elapsedMs: number, remainingMs: number }} TimerState
 * @typedef {{ elapsedMs: number, count: number }} HazardState
 * @typedef {{ kind: "won" | "lost" | "campaign-complete", reason: string | null, score: number }} Outcome
 * @typedef {object} GameState
 * @property {GamePhase} phase
 * @property {number} levelIndex
 * @property {import("../levels/campaign.js").LevelConfig} level
 * @property {Tile[]} tiles
 * @property {WaterState} water
 * @property {TimerState} timer
 * @property {HazardState} hazards
 * @property {number} score
 * @property {Outcome | null} outcome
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
      tiles.push({
        id: `tile-${row}-${column}`,
        row,
        column,
        terrain: "soil",
        crop: null,
        irrigation: {
          connected: false,
          waterPerSecond: level.irrigation.waterPerSecond,
        },
      });
    }
  }

  return {
    phase,
    levelIndex,
    level,
    tiles,
    water: {
      available: level.startingWater,
      capacity: level.waterCapacity,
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
  };
}

export function createInitialGameState() {
  return createLevelState(0, GAME_PHASE.MENU);
}

/**
 * All phase changes go through this reducer. Illegal transitions preserve the
 * original state object so callers cannot accidentally skip a phase.
 * @param {GameState} state
 * @param {{ type: string, reason?: string }} event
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
    default:
      throw new TypeError(`Unknown game-state event: ${event.type}`);
  }
}
