import { CAMPAIGN_LEVELS } from "./campaign.js";

/**
 * @typedef {{ threshold: number, name: string, radius: number, leafCount: number, leafColor: string, produceColor: string }} CropVisualStage
 * @typedef {{
 *   id: string,
 *   name: string,
 *   seedCost: number,
 *   growthDurationMs: number,
 *   waterPerGrowthCycle: number,
 *   droughtToleranceMs: number,
 *   scoreValue: number,
 *   availableLevels: string[],
 *   visualStages: CropVisualStage[]
 * }} CropDefinition
 */

const LEVEL_IDS = Object.freeze(CAMPAIGN_LEVELS.map((level) => level.id));

/** @param {CropDefinition} definition */
function defineCrop(definition) {
  return Object.freeze({
    ...definition,
    availableLevels: Object.freeze([...definition.availableLevels]),
    visualStages: Object.freeze(
      definition.visualStages.map((stage) => Object.freeze(stage)),
    ),
  });
}

export const DEFAULT_CROP_ID = "turnip";

export const CROP_DEFINITIONS = Object.freeze({
  turnip: defineCrop({
    id: "turnip",
    name: "Turnip",
    seedCost: 1,
    growthDurationMs: 3000,
    waterPerGrowthCycle: 0.5,
    droughtToleranceMs: 500,
    scoreValue: 8,
    availableLevels: LEVEL_IDS,
    visualStages: [
      { threshold: 0, name: "Sprout", radius: 8, leafCount: 2, leafColor: "#a9ce71", produceColor: "#e2d9a8" },
      { threshold: 0.45, name: "Rooting", radius: 12, leafCount: 4, leafColor: "#83b35b", produceColor: "#d8d9a2" },
      { threshold: 0.85, name: "Ripe", radius: 16, leafCount: 5, leafColor: "#6d9849", produceColor: "#f0e5c1" },
    ],
  }),
  bean: defineCrop({
    id: "bean",
    name: "Bean",
    seedCost: 2,
    growthDurationMs: 5000,
    waterPerGrowthCycle: 1.5,
    droughtToleranceMs: 2500,
    scoreValue: 14,
    availableLevels: LEVEL_IDS,
    visualStages: [
      { threshold: 0, name: "Sprout", radius: 8, leafCount: 2, leafColor: "#9bc66c", produceColor: "#b98958" },
      { threshold: 0.4, name: "Vining", radius: 13, leafCount: 4, leafColor: "#75aa58", produceColor: "#7f9d55" },
      { threshold: 0.85, name: "Ripe", radius: 17, leafCount: 5, leafColor: "#63934d", produceColor: "#c5d879" },
    ],
  }),
  melon: defineCrop({
    id: "melon",
    name: "Melon",
    seedCost: 3,
    growthDurationMs: 9000,
    waterPerGrowthCycle: 4,
    droughtToleranceMs: 6000,
    scoreValue: 30,
    availableLevels: LEVEL_IDS.slice(1),
    visualStages: [
      { threshold: 0, name: "Sprout", radius: 9, leafCount: 2, leafColor: "#78a568", produceColor: "#96b36d" },
      { threshold: 0.4, name: "Vining", radius: 14, leafCount: 4, leafColor: "#54864d", produceColor: "#9cbe63" },
      { threshold: 0.85, name: "Ripe", radius: 19, leafCount: 6, leafColor: "#477546", produceColor: "#e99b54" },
    ],
  }),
});

/** @param {string | null} cropId */
export function getCropDefinition(cropId) {
  return Object.prototype.hasOwnProperty.call(CROP_DEFINITIONS, cropId)
    ? CROP_DEFINITIONS[cropId]
    : null;
}

/** @param {string | null} cropId */
export function isCropAvailable(cropId, levelId) {
  const definition = getCropDefinition(cropId);
  return definition !== null && definition.availableLevels.includes(levelId);
}

/**
 * @param {CropDefinition} definition
 * @param {number} growthMs
 * @returns {CropVisualStage}
 */
export function getCropVisualStage(definition, growthMs) {
  const progress = Math.max(0, Math.min(1, growthMs / definition.growthDurationMs));
  for (let index = definition.visualStages.length - 1; index >= 0; index -= 1) {
    if (progress >= definition.visualStages[index].threshold) {
      return definition.visualStages[index];
    }
  }
  return definition.visualStages[0];
}
