import { CAMPAIGN_LEVELS } from "../levels/campaign.js";

export const CAMPAIGN_PROGRESS_KEY = "farm-tactician-campaign-progress-v1";

// Preserve saves made before Water's Edge gained its mixed-crop objective.
const LEGACY_COMPLETION_TARGETS = Object.freeze({
  "waters-edge": 28,
});

export function createInitialCampaignProgress() {
  return {
    unlockedLevelIndex: 0,
    bestScores: {},
  };
}

export function validateCampaignProgress(value) {
  if (
    value === null
    || typeof value !== "object"
    || !Number.isInteger(value.unlockedLevelIndex)
    || value.unlockedLevelIndex < 0
    || value.unlockedLevelIndex >= CAMPAIGN_LEVELS.length
    || value.bestScores === null
    || typeof value.bestScores !== "object"
    || Array.isArray(value.bestScores)
  ) {
    throw new TypeError("Saved campaign progress has an invalid shape.");
  }

  const bestScores = {};
  for (const [levelId, score] of Object.entries(value.bestScores)) {
    if (
      !CAMPAIGN_LEVELS.some((level) => level.id === levelId)
      || !Number.isInteger(score)
      || score < 0
    ) {
      throw new TypeError("Saved campaign progress contains an invalid best score.");
    }
    bestScores[levelId] = score;
  }
  for (let index = 0; index < value.unlockedLevelIndex; index += 1) {
    const previousLevel = CAMPAIGN_LEVELS[index];
    const completionTarget = LEGACY_COMPLETION_TARGETS[previousLevel.id]
      ?? previousLevel.objective.targetScore;
    const completionScore = bestScores[previousLevel.id];
    if (!Number.isInteger(completionScore) || completionScore < completionTarget) {
      throw new TypeError("Saved campaign unlocks are not backed by completed objectives.");
    }
  }

  return {
    unlockedLevelIndex: value.unlockedLevelIndex,
    bestScores,
  };
}

export function canSelectCampaignLevel(progress, levelIndex) {
  return Number.isInteger(levelIndex)
    && levelIndex >= 0
    && levelIndex <= progress.unlockedLevelIndex
    && levelIndex < CAMPAIGN_LEVELS.length;
}

export function recordCampaignScore(progress, levelIndex, score) {
  const current = validateCampaignProgress(progress);
  const level = CAMPAIGN_LEVELS[levelIndex];
  if (
    !level
    || levelIndex > current.unlockedLevelIndex
    || !Number.isInteger(score)
    || score < 0
  ) {
    throw new RangeError("A campaign score requires a valid unlocked level and non-negative integer score.");
  }

  return {
    unlockedLevelIndex: current.unlockedLevelIndex,
    bestScores: {
      ...current.bestScores,
      [level.id]: Math.max(current.bestScores[level.id] || 0, score),
    },
  };
}

export function recordCampaignWin(progress, levelIndex, score) {
  const level = CAMPAIGN_LEVELS[levelIndex];
  if (!level || !Number.isInteger(score) || score < level.objective.targetScore) {
    throw new RangeError("A campaign win requires a valid level and completed objective.");
  }
  const scoredProgress = recordCampaignScore(progress, levelIndex, score);
  return {
    ...scoredProgress,
    unlockedLevelIndex: Math.max(
      scoredProgress.unlockedLevelIndex,
      Math.min(levelIndex + 1, CAMPAIGN_LEVELS.length - 1),
    ),
  };
}

export function loadCampaignProgress(storage) {
  try {
    const targetStorage = storage || globalThis.localStorage;
    const serialized = targetStorage.getItem(CAMPAIGN_PROGRESS_KEY);
    if (serialized === null) {
      return { progress: createInitialCampaignProgress(), error: null };
    }
    return {
      progress: validateCampaignProgress(JSON.parse(serialized)),
      error: null,
    };
  } catch (error) {
    return {
      progress: createInitialCampaignProgress(),
      error: `Campaign progress could not be loaded: ${error.message}`,
    };
  }
}

export function saveCampaignProgress(progress, storage) {
  const validatedProgress = validateCampaignProgress(progress);
  const targetStorage = storage || globalThis.localStorage;
  targetStorage.setItem(CAMPAIGN_PROGRESS_KEY, JSON.stringify(validatedProgress));
}
