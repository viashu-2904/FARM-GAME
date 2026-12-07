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
    assert.ok(["harvest-score", "mixed-harvest"].includes(level.objective.type));
    assert.ok(level.objective.targetScore > 0);
    for (const requirement of level.objective.requiredCrops || []) {
      assert.ok(level.availableCrops.includes(requirement.cropId));
      assert.ok(Number.isInteger(requirement.count) && requirement.count > 0);
    }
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
  assert.equal(CAMPAIGN_LEVELS[1].objective.targetScore, 61);
  assert.deepEqual(CAMPAIGN_LEVELS[1].objective.requiredHarvestTiles, [
    { tileId: "tile-3-2", count: 1, label: "Lower bed (4,3)" },
  ]);
  assert.equal(CAMPAIGN_LEVELS[1].timer.durationMs, 45000);
  assert.equal(CAMPAIGN_LEVELS[1].geometryShift.intervalMs, 15000);
  assert.equal(CAMPAIGN_LEVELS[1].geometryShift.warningMs, 4000);
  assert.equal(CAMPAIGN_LEVELS[1].geometryShift.phases.length, 2);
  assert.deepEqual(
    CAMPAIGN_LEVELS[2].objective.requiredCrops,
    [
      { cropId: "turnip", count: 1 },
      { cropId: "bean", count: 1 },
      { cropId: "melon", count: 1 },
    ],
  );
  assert.deepEqual(CAMPAIGN_LEVELS[2].availableCrops, ["turnip", "bean", "melon"]);
  assert.equal(CAMPAIGN_LEVELS[2].startingWater, 32);
  assert.equal(CAMPAIGN_LEVELS[2].startingSeeds, 6);
  assert.equal(CAMPAIGN_LEVELS[2].objective.targetScore, 52);
  assert.equal(CAMPAIGN_LEVELS[2].timer.enabled, false);
  assert.ok(CAMPAIGN_LEVELS[2].terrainMap[2].includes(TERRAIN.OBSTACLE));
  assert.equal(CAMPAIGN_LEVELS[3].startingWater, 38);
  assert.equal(CAMPAIGN_LEVELS[3].startingSeeds, 9);
  assert.equal(CAMPAIGN_LEVELS[3].objective.targetScore, 66);
  assert.deepEqual(CAMPAIGN_LEVELS[3].objective.requiredCrops, [
    { cropId: "turnip", count: 1 },
    { cropId: "bean", count: 2 },
    { cropId: "melon", count: 1 },
  ]);
  assert.equal(CAMPAIGN_LEVELS[3].timer.durationMs, 42000);
  assert.equal(CAMPAIGN_LEVELS[3].geometryShift.intervalMs, 15000);
  assert.equal(CAMPAIGN_LEVELS[3].geometryShift.warningMs, 5000);
  assert.match(CAMPAIGN_LEVELS[3].description, /Briefing:/);
  assert.equal(new Set(CAMPAIGN_LEVELS.map((level) => level.difficulty.label)).size, 4);
  assert.notDeepEqual(
    CAMPAIGN_LEVELS[1].geometryHazards[0].cells,
    CAMPAIGN_LEVELS[3].geometryHazards[0].cells,
  );
});
