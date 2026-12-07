import assert from "node:assert/strict";
import test from "node:test";
import {
  CAMPAIGN_PROGRESS_KEY,
  canSelectCampaignLevel,
  createInitialCampaignProgress,
  loadCampaignProgress,
  recordCampaignScore,
  recordCampaignWin,
  saveCampaignProgress,
  validateCampaignProgress,
} from "../src/persistence/campaign-progress.js";

class MemoryStorage {
  values = new Map();

  getItem(key) {
    return this.values.get(key) ?? null;
  }

  setItem(key, value) {
    this.values.set(key, value);
  }
}

test("campaign completion unlocks the next level and retains the best score", () => {
  const progress = createInitialCampaignProgress();
  assert.equal(canSelectCampaignLevel(progress, 0), true);
  assert.equal(canSelectCampaignLevel(progress, 1), false);

  const firstWin = recordCampaignWin(progress, 0, 22);
  assert.equal(firstWin.unlockedLevelIndex, 1);
  assert.equal(firstWin.bestScores["first-furrow"], 22);
  assert.equal(canSelectCampaignLevel(firstWin, 1), true);

  const replayWin = recordCampaignWin(firstWin, 0, 18);
  assert.equal(replayWin.bestScores["first-furrow"], 22);
  assert.equal(replayWin.unlockedLevelIndex, 1);
  const bestAttempt = recordCampaignScore(progress, 0, 12);
  assert.equal(bestAttempt.bestScores["first-furrow"], 12);
  assert.equal(bestAttempt.unlockedLevelIndex, 0);
  assert.throws(() => recordCampaignWin(progress, 0, 7), /completed objective/);
  const scoredWin = recordCampaignWin(progress, 0, 8, 53);
  assert.equal(scoredWin.bestScores["first-furrow"], 53);
  assert.deepEqual(scoredWin.completedLevels, ["first-furrow"]);
});

test("campaign progress persists and invalid storage is reported", () => {
  const storage = new MemoryStorage();
  const progress = recordCampaignWin(createInitialCampaignProgress(), 0, 24);
  saveCampaignProgress(progress, storage);
  assert.equal(storage.getItem(CAMPAIGN_PROGRESS_KEY) !== null, true);
  assert.match(CAMPAIGN_PROGRESS_KEY, /-v\d+$/);
  assert.deepEqual(loadCampaignProgress(storage), { progress, error: null });

  storage.setItem(CAMPAIGN_PROGRESS_KEY, "{not-json");
  const invalid = loadCampaignProgress(storage);
  assert.deepEqual(invalid.progress, createInitialCampaignProgress());
  assert.match(invalid.error, /could not be loaded/);

  assert.throws(
    () => saveCampaignProgress({
      unlockedLevelIndex: 2,
      bestScores: { "first-furrow": 24 },
    }, storage),
    /not backed by a completed objective/,
  );
});

test("unavailable storage falls back to fresh progress and reports save failures", () => {
  const unavailableStorage = {
    getItem() {
      throw new Error("storage access denied");
    },
    setItem() {
      throw new Error("storage quota exceeded");
    },
  };
  const loaded = loadCampaignProgress(unavailableStorage);
  assert.deepEqual(loaded.progress, createInitialCampaignProgress());
  assert.match(loaded.error, /storage access denied/);
  assert.throws(
    () => saveCampaignProgress(createInitialCampaignProgress(), unavailableStorage),
    /storage quota exceeded/,
  );
});

test("saved Level 3 unlocks remain valid after the mixed-harvest objective change", () => {
  const legacyProgress = {
    unlockedLevelIndex: 3,
    bestScores: {
      "first-furrow": 8,
      "better-rows": 61,
      "waters-edge": 28,
    },
  };

  assert.deepEqual(validateCampaignProgress(legacyProgress), {
    ...legacyProgress,
    completedLevels: ["first-furrow", "better-rows", "waters-edge"],
  });
});
