import { expect, test as base } from "@playwright/test";
import { CAMPAIGN_LEVELS } from "../../src/levels/campaign.js";
import {
  gridToCanvas,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
} from "../../src/rendering/board-layout.js";
import { fitCanvasToViewport } from "../../src/rendering/fit-canvas.js";

const test = base.extend({
  pageErrors: async ({ page }, use) => {
    const diagnostics = [];
    const appOrigin = "http://127.0.0.1:4173";
    page.on("pageerror", (error) => diagnostics.push(error.stack || error.message));
    page.on("console", (message) => {
      if (message.type() === "warning" || message.type() === "error") {
        diagnostics.push(`console ${message.type()}: ${message.text()}`);
      }
    });
    page.on("request", (request) => {
      const requestUrl = new URL(request.url());
      if (["http:", "https:"].includes(requestUrl.protocol) && requestUrl.origin !== appOrigin) {
        diagnostics.push(`off-origin request: ${request.url()}`);
      }
    });
    page.on("requestfailed", (request) => {
      diagnostics.push(`failed request: ${request.url()}`);
    });
    page.on("response", (response) => {
      if (response.status() >= 400) {
        diagnostics.push(`HTTP ${response.status()}: ${response.url()}`);
      }
    });
    await use(diagnostics);
    expect(diagnostics, "No console warnings/errors, failed asset requests, or off-origin network calls").toEqual([]);
  },
});

async function clickTile(page, levelIndex, row, column) {
  const canvas = page.locator("#game-canvas");
  const bounds = await canvas.boundingBox();
  const point = gridToCanvas(row, column, CAMPAIGN_LEVELS[levelIndex]);
  if (bounds === null || point === null) {
    throw new RangeError(`Cannot click invalid level ${levelIndex} tile ${row},${column}.`);
  }

  const viewport = fitCanvasToViewport(
    bounds.width,
    bounds.height,
    LOGICAL_WIDTH,
    LOGICAL_HEIGHT,
  );
  await page.mouse.click(
    bounds.x + viewport.offsetX + point.x * viewport.scale,
    bounds.y + viewport.offsetY + point.y * viewport.scale,
  );
}

async function plantCrop(page, levelIndex, cropId, row, column) {
  const cropCount = page.locator("#crop-count");
  const currentCount = Number((await cropCount.textContent()).match(/^\d+/)?.[0] || 0);
  const cropButton = page.locator(`[data-crop="${cropId}"]`);
  if (await cropButton.getAttribute("aria-pressed") !== "true") {
    await cropButton.click();
  }
  const plantButton = page.locator('[data-tool="plant"]');
  if (await plantButton.getAttribute("aria-pressed") !== "true") {
    await plantButton.click();
  }
  await clickTile(page, levelIndex, row, column);
  try {
    await expect(cropCount).toContainText(`${currentCount + 1} planted`);
  } catch (error) {
    const feedback = await page.evaluate(() => ({
      status: document.querySelector("#game-status")?.textContent,
      instructions: document.querySelector("#game-instructions")?.textContent,
      announcement: document.querySelector("#game-announcement")?.textContent,
      crop: document.querySelector("#selected-crop")?.textContent,
      tool: document.querySelector("#selected-tool")?.textContent,
      water: document.querySelector("#water-value")?.textContent,
      score: document.querySelector("#score-value")?.textContent,
      phase: document.querySelector("#primary-control")?.textContent,
    }));
    throw new Error(`${error.message}\nPlant feedback: ${JSON.stringify(feedback)}`);
  }
}

async function harvestAt(page, levelIndex, row, column) {
  await clickTile(page, levelIndex, row, column);
}

async function expectCropCount(page, expected, timeout) {
  const cropCount = page.locator("#crop-count");
  try {
    await expect(cropCount).toHaveText(expected, { timeout });
  } catch (error) {
    await page.locator("#game-canvas").focus();
    await page.keyboard.press("ArrowDown");
    const feedback = await page.evaluate(() => ({
      status: document.querySelector("#game-status")?.textContent,
      instructions: document.querySelector("#game-instructions")?.textContent,
      announcement: document.querySelector("#game-announcement")?.textContent,
      water: document.querySelector("#water-value")?.textContent,
      timer: document.querySelector("#timer-value")?.textContent,
      cropCount: document.querySelector("#crop-count")?.textContent,
    }));
    throw new Error(`${error.message}\nLast game feedback: ${JSON.stringify(feedback)}`);
  }
}

async function expectSelectedCell(page, row, column, terrain, timeout = 12_000) {
  await expect(page.locator("#game-announcement")).toContainText(
    `Selected row ${row + 1}, column ${column + 1}: ${terrain}.`,
    { timeout },
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
});

test("plays the tutorial and four-level campaign through real controls", async ({ page, pageErrors }) => {
  const primary = page.locator("#primary-control");
  const canvas = page.locator("#game-canvas");
  const announcement = page.locator("#game-announcement");
  const resultsTitle = page.locator("#results-title");

  await expect(page).toHaveTitle("Farm Tactician");
  await expect(page.locator("#level-name")).toHaveText("First Furrow");
  await expect(page.locator("#debug-control")).toBeHidden();
  await expect(primary).toHaveText("Start level");
  await expect(page.locator('#level-select option[value="better-rows"]')).toBeDisabled();
  await page.context().setOffline(true);
  await primary.click();
  await expect(page.locator("#tutorial-progress")).toHaveText("STEP 1 OF 6");

  await page.locator('[data-crop="turnip"]').click();
  await expect(page.locator("#tutorial-title")).toHaveText("Plant your crop");
  await canvas.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#tutorial-title")).toHaveText("Choose a channel pattern");

  await page.locator('[data-tool="irrigate"]').click();
  await page.locator('[data-irrigation-pattern="single"]').click();
  await expect(page.locator("#tutorial-title")).toHaveText("Connect the water");
  await clickTile(page, 0, 1, 1);
  await expect(page.locator("#tutorial-title")).toHaveText("Wait for growth");
  await expectCropCount(page, "1 planted · 1 ripe", 10_000);
  await expect(page.locator("#tutorial-title")).toHaveText("Harvest your crop");

  await page.locator('[data-tool="harvest"]').click();
  await canvas.focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(resultsTitle).toHaveText("Level complete");
  await expect(page.locator("#score-value")).toHaveText("8 / 8");
  await expect(page.locator('#level-select option[value="better-rows"]')).toBeEnabled();
  await page.locator("#results-next").click();

  await expect(page.locator("#level-name")).toHaveText("Better Rows");
  await expect(page.locator("#timer-value")).toHaveText("00:45");
  await expect(page.locator("#level-objective")).toContainText("61 points");
  await expect(page.locator("#level-objective")).toContainText("Lower bed (4,3) 0/1");
  const pause = page.locator("#pause-control");
  await pause.click();
  await expect(pause).toHaveText("Resume");
  const pausedTime = await page.locator("#timer-value").textContent();
  const pausedGate = await page.locator("#geometry-shift-value").textContent();
  await page.waitForTimeout(1200);
  await expect(page.locator("#timer-value")).toHaveText(pausedTime);
  await expect(page.locator("#geometry-shift-value")).toHaveText(pausedGate);
  await pause.click();
  await expect(pause).toHaveText("Pause");

  await page.locator("#restart-control").click();
  await expect(page.locator("#restart-dialog")).toBeVisible();
  await page.locator("#restart-confirm").click();
  await expect(page.locator("#timer-value")).toHaveText("00:45");
  await expect(page.locator("#water-value")).toHaveText("36.0 / 36");
  await expect(page.locator("#geometry-shift-value")).toHaveText("Gate · 00:15");

  await canvas.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expectSelectedCell(page, 2, 3, "soil");
  await expectSelectedCell(page, 2, 3, "obstacle", 20_000);

  await page.locator("#restart-control").click();
  await page.locator("#restart-confirm").click();
  await page.locator('[data-tool="irrigate"]').click();
  await clickTile(page, 1, 1, 1);
  await plantCrop(page, 1, "melon", 1, 2);
  await plantCrop(page, 1, "melon", 2, 1);
  await expectCropCount(page, "2 planted · 2 ripe", 12_000);
  await page.locator('[data-tool="harvest"]').click();
  await harvestAt(page, 1, 1, 2);
  await harvestAt(page, 1, 2, 1);
  await expect(page.locator("#score-value")).toHaveText("60 / 61");

  await canvas.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expectSelectedCell(page, 2, 3, "obstacle", 20_000);

  await page.locator('[data-tool="irrigate"]').click();
  await page.locator('[data-irrigation-pattern="route"]').click();
  await clickTile(page, 1, 2, 2);
  await plantCrop(page, 1, "turnip", 3, 2);
  await expectCropCount(page, "1 planted · 1 ripe", 8_000);
  await page.locator('[data-tool="harvest"]').click();
  await harvestAt(page, 1, 3, 2);
  await expect(resultsTitle).toHaveText("Level complete");
  await expect(page.locator("#score-value")).toHaveText("68 / 61");
  await page.locator("#results-next").click();

  await expect(page.locator("#level-name")).toHaveText("Water's Edge");
  await expect(page.locator("#timer-metric")).toBeHidden();
  await page.locator('[data-tool="irrigate"]').click();
  await page.locator('[data-irrigation-pattern="route"]').click();
  await clickTile(page, 2, 2, 2);
  await plantCrop(page, 2, "turnip", 1, 1);
  await plantCrop(page, 2, "bean", 2, 1);
  await plantCrop(page, 2, "melon", 3, 2);
  await expectCropCount(page, "3 planted · 3 ripe", 12_000);
  await page.locator('[data-tool="harvest"]').click();
  await harvestAt(page, 2, 1, 1);
  await harvestAt(page, 2, 2, 1);
  await harvestAt(page, 2, 3, 2);
  await expect(resultsTitle).toHaveText("Level complete");
  await expect(page.locator("#score-value")).toHaveText("52 / 52");
  await page.locator("#results-next").click();

  await expect(page.locator("#level-name")).toHaveText("Final Harvest");
  await expect(page.locator("#level-objective")).toContainText("42s clock");
  await page.locator('[data-tool="irrigate"]').click();
  await page.locator('[data-irrigation-pattern="route"]').click();
  await clickTile(page, 3, 4, 2);
  await page.waitForTimeout(4_000);
  await plantCrop(page, 3, "turnip", 3, 1);
  await plantCrop(page, 3, "bean", 4, 3);
  await plantCrop(page, 3, "melon", 5, 0);
  await plantCrop(page, 3, "bean", 5, 1);
  await expectCropCount(page, "4 planted · 4 ripe", 12_000);

  await canvas.focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  const nextGate = await page.locator("#geometry-shift-value").getAttribute("aria-label");
  await expectSelectedCell(page, 2, 4, nextGate.includes("East gate") ? "soil" : "obstacle");

  await page.locator('[data-tool="harvest"]').click();
  await harvestAt(page, 3, 3, 1);
  await harvestAt(page, 3, 4, 3);
  await harvestAt(page, 3, 5, 0);
  await harvestAt(page, 3, 5, 1);
  await expect(resultsTitle).toHaveText("Level complete");
  await expect(page.locator("#score-value")).toHaveText("66 / 66");
  await page.locator("#results-next").click();
  await expect(resultsTitle).toHaveText("Campaign complete");
  await expect(announcement).toContainText("Campaign complete");

  await page.context().setOffline(false);
  await page.reload();
  await expect(page.locator("#game-status")).toContainText("Ready to farm");
  for (const levelId of [
    "first-furrow",
    "better-rows",
    "waters-edge",
    "final-harvest",
  ]) {
    await expect(page.locator(`#level-select option[value="${levelId}"]`)).toBeEnabled();
  }
  const savedProgress = await page.evaluate(() => (
    JSON.parse(localStorage.getItem("farm-tactician-campaign-progress-v1"))
  ));
  expect(savedProgress.unlockedLevelIndex).toBe(3);
  expect(savedProgress.completedLevels).toEqual([
    "first-furrow",
    "better-rows",
    "waters-edge",
    "final-harvest",
  ]);
  expect(Object.keys(savedProgress.bestScores)).toHaveLength(4);
});

test("corrupt campaign data falls back safely and development debug mode is opt-in", async ({ page, pageErrors }) => {
  await page.goto("/?debug=1");
  await expect(page.locator("#debug-control")).toBeVisible();
  await page.locator("#game-canvas").focus();
  await page.keyboard.press("d");
  await expect(page.locator("#debug-control")).toHaveText("Debug: On");
  await page.keyboard.press("d");
  await expect(page.locator("#debug-control")).toHaveText("Debug: Off");

  await page.evaluate(() => {
    localStorage.setItem("farm-tactician-campaign-progress-v1", "{invalid json");
  });
  await page.reload();
  await expect(page.locator("#game-status")).toContainText("Ready to farm");
  await expect(page.locator("#game-instructions")).toContainText("could not be loaded");
  await page.locator("#primary-control").click();
  await expect(page.locator("#pause-control")).toBeEnabled();
  await expect(page.locator("#debug-control")).toBeVisible();
  await expect(page.locator("#debug-control")).toHaveText("Debug: Off");
});
