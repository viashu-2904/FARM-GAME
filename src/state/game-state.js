import { CAMPAIGN_LEVELS, TERRAIN } from "../levels/campaign.js";
import { applyGeometryPhase } from "../simulation/geometry.js";
import {
  canSelectCampaignLevel,
  createInitialCampaignProgress,
  recordCampaignScore,
  recordCampaignWin,
  validateCampaignProgress,
} from "../persistence/campaign-progress.js";
import { createOutcomeSnapshot } from "../simulation/scoring.js";

/**
 * @typedef {"MENU" | "PLAYING" | "PAUSED" | "LEVEL_WON" | "LEVEL_LOST" | "CAMPAIGN_COMPLETE"} GamePhase
 * @typedef {"soil" | "fertile-soil" | "dry" | "water-source" | "irrigation-channel" | "boundary" | "obstacle"} TerrainType
 * @typedef {"planted" | "growing" | "mature" | "withered"} CropStatus
 * @typedef {"waiting" | "irrigated" | "insufficient-water" | "stored-moisture" | "mature" | "withered"} CropWaterStatus
 * @typedef {{ type: string, growthMs: number, droughtMs: number, status: CropStatus, waterStatus: CropWaterStatus }} Crop
 * @typedef {{ connected: boolean, waterPerSecond: number, baseTerrain: TerrainType }} Irrigation
 * @typedef {{ id: string, row: number, column: number, terrain: TerrainType, crop: Crop | null, irrigation: Irrigation | null, geometryBlocked: boolean }} Tile
 * @typedef {{ available: number, capacity: number }} WaterState
 * @typedef {{ elapsedMs: number, remainingMs: number }} TimerState
 * @typedef {{ elapsedMs: number, count: number }} HazardState
 * @typedef {{ elapsedMs: number, phaseIndex: number, shiftCount: number }} GeometryState
 * @typedef {{ message: string, remainingMs: number }} GameFeedback
 * @typedef {{ harvestYield: number, objectiveBonus: number, waterEfficiencyBonus: number, timeBonus: number, total: number }} ScoreBreakdown
 * @typedef {{ kind: "won" | "lost" | "campaign-complete", reason: string | null, score: number, scoreBreakdown: ScoreBreakdown, harvestedCrops: Record<string, number>, waterRemaining: number, waterUsed: number, timeRemainingMs: number }} Outcome
 * @typedef {"START" | "PAUSE" | "RESUME" | "WIN" | "LOSE" | "ADVANCE" | "RETRY" | "RESTART" | "SELECT_LEVEL" | "MAIN_MENU" | "RESET_PROGRESS" | "FEEDBACK"} GameStateEventType
 * @typedef {{ type: GameStateEventType, reason?: string, message?: string, levelIndex?: number }} GameStateEvent
 * @typedef {object} GameState
 * @property {GamePhase} phase
 * @property {number} levelIndex
 * @property {import("../levels/campaign.js").LevelConfig} level
 * @property {Tile[]} tiles
 * @property {WaterState} water
 * @property {{ available: number, capacity: number }} seeds
 * @property {TimerState} timer
 * @property {HazardState} hazards
 * @property {GeometryState} geometry
 * @property {number} score
 * @property {Record<string, number>} harvestedCrops
 * @property {Record<string, number>} harvestedTiles
 * @property {{ unlockedLevelIndex: number, bestScores: Record<string, number>, completedLevels: string[] }} campaignProgress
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

export function isLevelObjectiveComplete(state) {
  const { objective } = state.level;
  return state.score >= objective.targetScore
    && (objective.requiredCrops || []).every(({ cropId, count }) => (
      (state.harvestedCrops?.[cropId] || 0) >= count
    ))
    && (objective.requiredHarvestTiles || []).every(({ tileId, count }) => (
      (state.harvestedTiles?.[tileId] || 0) >= count
    ));
}

function createLevelState(levelIndex, phase, campaignProgress) {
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
            waterPerSecond: level.difficulty.channelWaterPerSecond,
            baseTerrain: TERRAIN.SOIL,
          }
          : null,
        geometryBlocked: false,
      });
    }
  }

  const connectedTiles = applyGeometryPhase(tiles, level, 0);
  return {
    phase,
    levelIndex,
    level,
    campaignProgress,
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
      remainingMs: level.timer.enabled ? level.timer.durationMs : 0,
    },
    hazards: {
      elapsedMs: 0,
      count: 0,
    },
    geometry: {
      elapsedMs: 0,
      phaseIndex: 0,
      shiftCount: 0,
    },
    score: 0,
    harvestedCrops: {},
    harvestedTiles: {},
    outcome: null,
    feedback: null,
  };
}

export function createInitialGameState(progress = createInitialCampaignProgress()) {
  return createLevelState(0, GAME_PHASE.MENU, validateCampaignProgress(progress));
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
    case "WIN": {
      if (
        state.phase !== GAME_PHASE.PLAYING
        || !isLevelObjectiveComplete(state)
      ) {
        return state;
      }
      const winOutcome = createOutcomeSnapshot(state, "won", null);
      return {
        ...state,
        phase: GAME_PHASE.LEVEL_WON,
        campaignProgress: recordCampaignWin(
          state.campaignProgress,
          state.levelIndex,
          state.score,
          winOutcome.score,
        ),
        outcome: winOutcome,
      };
    }
    case "LOSE": {
      if (state.phase !== GAME_PHASE.PLAYING) {
        return state;
      }
      const loseOutcome = createOutcomeSnapshot(
        state,
        "lost",
        event.reason || "unknown",
      );
      return {
        ...state,
        phase: GAME_PHASE.LEVEL_LOST,
        campaignProgress: recordCampaignScore(
          state.campaignProgress,
          state.levelIndex,
          loseOutcome.score,
        ),
        outcome: loseOutcome,
      };
    }
    case "ADVANCE":
      if (state.phase !== GAME_PHASE.LEVEL_WON || state.outcome?.kind !== "won") {
        return state;
      }
      if (state.levelIndex + 1 >= CAMPAIGN_LEVELS.length) {
        return {
          ...state,
          phase: GAME_PHASE.CAMPAIGN_COMPLETE,
          outcome: { ...state.outcome, kind: "campaign-complete" },
        };
      }
      if (!canSelectCampaignLevel(state.campaignProgress, state.levelIndex + 1)) {
        return state;
      }
      return createLevelState(
        state.levelIndex + 1,
        GAME_PHASE.PLAYING,
        state.campaignProgress,
      );
    case "MAIN_MENU":
      return [
        GAME_PHASE.LEVEL_WON,
        GAME_PHASE.LEVEL_LOST,
        GAME_PHASE.CAMPAIGN_COMPLETE,
      ].includes(state.phase)
        ? createLevelState(0, GAME_PHASE.MENU, state.campaignProgress)
        : state;
    case "RESET_PROGRESS":
      return state.phase === GAME_PHASE.MENU
        ? createLevelState(0, GAME_PHASE.MENU, createInitialCampaignProgress())
        : state;
    case "RETRY":
      return state.phase === GAME_PHASE.LEVEL_LOST
        && canSelectCampaignLevel(state.campaignProgress, state.levelIndex)
        ? createLevelState(state.levelIndex, GAME_PHASE.PLAYING, state.campaignProgress)
        : state;
    case "RESTART": {
      const levelIndex = state.phase === GAME_PHASE.CAMPAIGN_COMPLETE ? 0 : state.levelIndex;
      return canSelectCampaignLevel(state.campaignProgress, levelIndex)
        ? createLevelState(levelIndex, GAME_PHASE.PLAYING, state.campaignProgress)
        : state;
    }
    case "SELECT_LEVEL":
      if (
        ![GAME_PHASE.MENU, GAME_PHASE.LEVEL_WON, GAME_PHASE.LEVEL_LOST, GAME_PHASE.CAMPAIGN_COMPLETE].includes(state.phase)
        || !Number.isInteger(event.levelIndex)
        || !canSelectCampaignLevel(state.campaignProgress, event.levelIndex)
      ) {
        return state;
      }
      return createLevelState(event.levelIndex, GAME_PHASE.MENU, state.campaignProgress);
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
