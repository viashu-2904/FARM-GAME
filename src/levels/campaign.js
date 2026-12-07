/**
 * @typedef {object} LevelConfig
 * @property {string} id
 * @property {string} name
 * @property {string} description
 * @property {number} rows
 * @property {number} columns
 * @property {number} durationMs
 * @property {number} targetScore
 * @property {number} startingWater
 * @property {number} waterCapacity
 * @property {number} startingSeeds
 * @property {number} seedCapacity
 * @property {string[][]} terrainMap
 * @property {{ setupCost: number, waterPerSecond: number }} irrigation
 * @property {{ intervalMs: number, waterLoss: number }} hazard
 */

export const TERRAIN = Object.freeze({
  SOIL: "soil",
  FERTILE_SOIL: "fertile-soil",
  DRY: "dry",
  WATER_SOURCE: "water-source",
  IRRIGATION_CHANNEL: "irrigation-channel",
  BOUNDARY: "boundary",
  OBSTACLE: "obstacle",
});

const STARTING_TERRAIN = Object.freeze([
  Object.freeze([
    TERRAIN.BOUNDARY,
    TERRAIN.BOUNDARY,
    TERRAIN.BOUNDARY,
    TERRAIN.BOUNDARY,
    TERRAIN.BOUNDARY,
    TERRAIN.BOUNDARY,
  ]),
  Object.freeze([
    TERRAIN.WATER_SOURCE,
    TERRAIN.IRRIGATION_CHANNEL,
    TERRAIN.FERTILE_SOIL,
    TERRAIN.OBSTACLE,
    TERRAIN.SOIL,
    TERRAIN.BOUNDARY,
  ]),
  Object.freeze([
    TERRAIN.BOUNDARY,
    TERRAIN.SOIL,
    TERRAIN.FERTILE_SOIL,
    TERRAIN.DRY,
    TERRAIN.SOIL,
    TERRAIN.BOUNDARY,
  ]),
  Object.freeze([
    TERRAIN.BOUNDARY,
    TERRAIN.SOIL,
    TERRAIN.FERTILE_SOIL,
    TERRAIN.SOIL,
    TERRAIN.SOIL,
    TERRAIN.BOUNDARY,
  ]),
]);

function createLevel(
  id,
  name,
  description,
  durationMs,
  targetScore,
  hazardIntervalMs,
  hazardWaterLoss,
  startingSeeds,
) {
  return Object.freeze({
    id,
    name,
    description,
    rows: 4,
    columns: 6,
    terrainMap: STARTING_TERRAIN,
    durationMs,
    targetScore,
    startingWater: 20,
    waterCapacity: 20,
    startingSeeds,
    seedCapacity: startingSeeds,
    irrigation: Object.freeze({
      setupCost: 2,
      waterPerSecond: 0.1,
    }),
    hazard: Object.freeze({
      intervalMs: hazardIntervalMs,
      waterLoss: hazardWaterLoss,
    }),
  });
}

/** @type {ReadonlyArray<Readonly<LevelConfig>>} */
export const CAMPAIGN_LEVELS = Object.freeze([
  createLevel("first-furrow", "First Furrow", "Learn to plant, irrigate, and harvest.", 60000, 20, 10000, 1, 8),
  createLevel("better-rows", "Better Rows", "Plan a larger harvest with less time.", 55000, 30, 9000, 1, 10),
  createLevel("waters-edge", "Water's Edge", "Keep crops growing through dry spells.", 50000, 40, 8000, 2, 12),
  createLevel("final-harvest", "Final Harvest", "Complete the campaign under pressure.", 45000, 50, 7000, 2, 14),
]);
