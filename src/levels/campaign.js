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
 * @property {{ setupCost: number, waterPerSecond: number }} irrigation
 * @property {{ type: string, growthMs: number, scoreValue: number }} crop
 * @property {{ intervalMs: number, waterLoss: number }} hazard
 */

function createLevel(id, name, description, durationMs, targetScore, hazardIntervalMs, hazardWaterLoss) {
  return Object.freeze({
    id,
    name,
    description,
    rows: 4,
    columns: 6,
    durationMs,
    targetScore,
    startingWater: 20,
    waterCapacity: 20,
    irrigation: Object.freeze({
      setupCost: 2,
      waterPerSecond: 0.1,
    }),
    crop: Object.freeze({
      type: "turnip",
      growthMs: 3000,
      scoreValue: 10,
    }),
    hazard: Object.freeze({
      intervalMs: hazardIntervalMs,
      waterLoss: hazardWaterLoss,
    }),
  });
}

/** @type {ReadonlyArray<Readonly<LevelConfig>>} */
export const CAMPAIGN_LEVELS = Object.freeze([
  createLevel("first-furrow", "First Furrow", "Learn to plant, irrigate, and harvest.", 60000, 20, 10000, 1),
  createLevel("better-rows", "Better Rows", "Plan a larger harvest with less time.", 55000, 30, 9000, 1),
  createLevel("waters-edge", "Water's Edge", "Keep crops growing through dry spells.", 50000, 40, 8000, 2),
  createLevel("final-harvest", "Final Harvest", "Complete the campaign under pressure.", 45000, 50, 7000, 2),
]);
