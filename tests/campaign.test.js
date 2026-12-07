import assert from "node:assert/strict";
import test from "node:test";
import { CAMPAIGN_LEVELS, TERRAIN } from "../src/levels/campaign.js";
import { CROP_DEFINITIONS } from "../src/levels/crops.js";

test("the four campaign levels have distinct, complete configurations", () => {
  assert.equal(CAMPAIGN_LEVELS.length, 4);
  assert.equal(new Set(CAMPAIGN_LEVELS.map((level) => level.grid.join("\n"))).size, 4);

  for (const [index, level] of CAMPAIGN_LEVELS.entries()) {
    assert.equal(level.terrainMap.length, level.rows);
    assert.ok(level.terrainMap.every((row) => row.length === level.columns));
    assert.equal(
      level.terrainMap[level.waterSource.row][level.waterSource.column],
      TERRAIN.WATER_SOURCE,
    );
    const adjacentChannel = [
      [level.waterSource.row - 1, level.waterSource.column],
      [level.waterSource.row + 1, level.waterSource.column],
      [level.waterSource.row, level.waterSource.column - 1],
      [level.waterSource.row, level.waterSource.column + 1],
    ].some(([row, column]) => level.grid[row]?.[column] === "C");
    assert.equal(adjacentChannel, index >= 2);
    assert.ok(level.startingWater >= 0);
    assert.ok(level.startingWater <= level.waterCapacity);
    assert.ok(level.availableCrops.length > 0);
    assert.ok(level.availableCrops.every((cropId) => (
      Object.prototype.hasOwnProperty.call(CROP_DEFINITIONS, cropId)
    )));
    assert.equal(level.objective.type, "harvest-score");
    assert.ok(level.objective.targetScore > 0);
    assert.ok(level.timer.enabled || level.timer.durationMs === 0);
    assert.ok(level.geometryHazards.length > 0);
    assert.ok(level.difficulty.label);
    assert.ok(level.difficulty.irrigationSetupCost > 0);
    assert.ok(level.difficulty.hazardIntervalMs > 0);

    for (const hazard of level.geometryHazards) {
      for (const [row, column] of hazard.cells) {
        assert.equal(level.terrainMap[row][column], hazard.terrain);
      }
    }
  }

  assert.equal(CAMPAIGN_LEVELS[2].timer.enabled, false);
  assert.equal(CAMPAIGN_LEVELS[0].timer.enabled, false);
  assert.equal(CAMPAIGN_LEVELS[0].difficulty.hazardWaterLoss, 0);
  assert.equal(CAMPAIGN_LEVELS[0].startingWater, 40);
  assert.equal(CAMPAIGN_LEVELS[0].objective.targetScore, 8);
  assert.equal(CAMPAIGN_LEVELS[1].startingWater, 36);
  assert.equal(CAMPAIGN_LEVELS[1].objective.targetScore, 45);
  assert.equal(CAMPAIGN_LEVELS[1].timer.durationMs, 75000);
  assert.equal(CAMPAIGN_LEVELS[1].geometryShift.intervalMs, 15000);
  assert.equal(CAMPAIGN_LEVELS[1].geometryShift.warningMs, 4000);
  assert.equal(CAMPAIGN_LEVELS[1].geometryShift.phases.length, 2);
  assert.equal(new Set(CAMPAIGN_LEVELS.map((level) => level.difficulty.label)).size, 4);
  assert.notDeepEqual(
    CAMPAIGN_LEVELS[1].geometryHazards[0].cells,
    CAMPAIGN_LEVELS[3].geometryHazards[0].cells,
  );
});
