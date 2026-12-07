# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: campaign.spec.js >> plays the tutorial and four-level campaign through real controls
- Location: tests\e2e\campaign.spec.js:80:1

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: locator('#crop-count')
Expected substring: "1 planted"
Received string:    "0 planted · 0 ripe"
Timeout: 12000ms

Call log:
  - Expect "toContainText" locator('#crop-count') with timeout 12000ms
  - waiting for locator('#crop-count')
    27 × locator resolved to <strong id="crop-count" class="metric-value" aria-label="0 crops planted, 0 ripe">0 planted · 0 ripe</strong>
       - unexpected value "0 planted · 0 ripe"

```

```yaml
- strong: 0 planted · 0 ripe
```

# Test source

```ts
  1   | import { expect, test as base } from "@playwright/test";
  2   | import { CAMPAIGN_LEVELS } from "../../src/levels/campaign.js";
  3   | import {
  4   |   gridToCanvas,
  5   |   LOGICAL_HEIGHT,
  6   |   LOGICAL_WIDTH,
  7   | } from "../../src/rendering/board-layout.js";
  8   | import { fitCanvasToViewport } from "../../src/rendering/fit-canvas.js";
  9   | 
  10  | const test = base.extend({
  11  |   pageErrors: async ({ page }, use) => {
  12  |     const errors = [];
  13  |     page.on("pageerror", (error) => errors.push(error.stack || error.message));
  14  |     await use(errors);
  15  |     expect(errors, "Unexpected uncaught browser errors").toEqual([]);
  16  |   },
  17  | });
  18  | 
  19  | async function clickTile(page, levelIndex, row, column) {
  20  |   const canvas = page.locator("#game-canvas");
  21  |   const bounds = await canvas.boundingBox();
  22  |   const point = gridToCanvas(row, column, CAMPAIGN_LEVELS[levelIndex]);
  23  |   if (bounds === null || point === null) {
  24  |     throw new RangeError(`Cannot click invalid level ${levelIndex} tile ${row},${column}.`);
  25  |   }
  26  | 
  27  |   const viewport = fitCanvasToViewport(
  28  |     bounds.width,
  29  |     bounds.height,
  30  |     LOGICAL_WIDTH,
  31  |     LOGICAL_HEIGHT,
  32  |   );
  33  |   await page.mouse.click(
  34  |     bounds.x + viewport.offsetX + point.x * viewport.scale,
  35  |     bounds.y + viewport.offsetY + point.y * viewport.scale,
  36  |   );
  37  | }
  38  | 
  39  | async function plantCrop(page, levelIndex, cropId, row, column) {
  40  |   const cropCount = page.locator("#crop-count");
  41  |   const currentCount = Number((await cropCount.textContent()).match(/^\d+/)?.[0] || 0);
  42  |   await page.locator(`[data-crop="${cropId}"]`).click();
  43  |   await clickTile(page, levelIndex, row, column);
> 44  |   await expect(cropCount).toContainText(`${currentCount + 1} planted`);
      |                           ^ Error: expect(locator).toContainText(expected) failed
  45  | }
  46  | 
  47  | async function harvestAt(page, levelIndex, row, column) {
  48  |   await clickTile(page, levelIndex, row, column);
  49  | }
  50  | 
  51  | async function expectCropCount(page, expected, timeout) {
  52  |   const cropCount = page.locator("#crop-count");
  53  |   try {
  54  |     await expect(cropCount).toHaveText(expected, { timeout });
  55  |   } catch (error) {
  56  |     const feedback = await page.evaluate(() => ({
  57  |       status: document.querySelector("#game-status")?.textContent,
  58  |       instructions: document.querySelector("#game-instructions")?.textContent,
  59  |       announcement: document.querySelector("#game-announcement")?.textContent,
  60  |       water: document.querySelector("#water-value")?.textContent,
  61  |       timer: document.querySelector("#timer-value")?.textContent,
  62  |       cropCount: document.querySelector("#crop-count")?.textContent,
  63  |     }));
  64  |     throw new Error(`${error.message}\nLast game feedback: ${JSON.stringify(feedback)}`);
  65  |   }
  66  | }
  67  | 
  68  | async function expectSelectedCell(page, row, column, terrain) {
  69  |   await expect(page.locator("#game-announcement")).toContainText(
  70  |     `Selected row ${row + 1}, column ${column + 1}: ${terrain}.`,
  71  |   );
  72  | }
  73  | 
  74  | test.beforeEach(async ({ page }) => {
  75  |   await page.goto("/");
  76  |   await page.evaluate(() => window.localStorage.clear());
  77  |   await page.reload();
  78  | });
  79  | 
  80  | test("plays the tutorial and four-level campaign through real controls", async ({ page }) => {
  81  |   const primary = page.locator("#primary-control");
  82  |   const canvas = page.locator("#game-canvas");
  83  |   const announcement = page.locator("#game-announcement");
  84  |   const resultsTitle = page.locator("#results-title");
  85  | 
  86  |   await expect(page).toHaveTitle("Farm Tactician");
  87  |   await expect(page.locator("#level-name")).toHaveText("First Furrow");
  88  |   await expect(primary).toHaveText("Start level");
  89  |   await expect(page.locator('#level-select option[value="better-rows"]')).toBeDisabled();
  90  |   await primary.click();
  91  |   await expect(page.locator("#tutorial-progress")).toHaveText("STEP 1 OF 6");
  92  | 
  93  |   await page.locator('[data-crop="turnip"]').click();
  94  |   await expect(page.locator("#tutorial-title")).toHaveText("Plant your crop");
  95  |   await canvas.focus();
  96  |   await page.keyboard.press("Enter");
  97  |   await expect(page.locator("#tutorial-title")).toHaveText("Choose a channel pattern");
  98  | 
  99  |   await page.locator('[data-tool="irrigate"]').click();
  100 |   await page.locator('[data-irrigation-pattern="single"]').click();
  101 |   await expect(page.locator("#tutorial-title")).toHaveText("Connect the water");
  102 |   await canvas.focus();
  103 |   await page.keyboard.press("ArrowUp");
  104 |   await page.keyboard.press("Enter");
  105 |   await expect(page.locator("#tutorial-title")).toHaveText("Wait for growth");
  106 |   await expectCropCount(page, "1 planted · 1 ripe", 10_000);
  107 |   await expect(page.locator("#tutorial-title")).toHaveText("Harvest your crop");
  108 | 
  109 |   await page.locator('[data-tool="harvest"]').click();
  110 |   await canvas.focus();
  111 |   await page.keyboard.press("ArrowDown");
  112 |   await page.keyboard.press("Enter");
  113 |   await expect(resultsTitle).toHaveText("Level complete");
  114 |   await expect(page.locator("#score-value")).toHaveText("8 / 8");
  115 |   await expect(page.locator('#level-select option[value="better-rows"]')).toBeEnabled();
  116 |   await page.locator("#results-next").click();
  117 | 
  118 |   await expect(page.locator("#level-name")).toHaveText("Better Rows");
  119 |   await expect(page.locator("#timer-value")).toHaveText("01:15");
  120 |   const pause = page.locator("#pause-control");
  121 |   await pause.click();
  122 |   await expect(pause).toHaveText("Resume");
  123 |   const pausedTime = await page.locator("#timer-value").textContent();
  124 |   const pausedGate = await page.locator("#geometry-shift-value").textContent();
  125 |   await page.waitForTimeout(1200);
  126 |   await expect(page.locator("#timer-value")).toHaveText(pausedTime);
  127 |   await expect(page.locator("#geometry-shift-value")).toHaveText(pausedGate);
  128 |   await pause.click();
  129 |   await expect(pause).toHaveText("Pause");
  130 | 
  131 |   await page.locator("#restart-control").click();
  132 |   await expect(page.locator("#restart-dialog")).toBeVisible();
  133 |   await page.locator("#restart-confirm").click();
  134 |   await expect(page.locator("#timer-value")).toHaveText("01:15");
  135 |   await expect(page.locator("#water-value")).toHaveText("36.0 / 36");
  136 |   await expect(page.locator("#geometry-shift-value")).toHaveText("Gate · 00:15");
  137 | 
  138 |   await canvas.focus();
  139 |   await page.keyboard.press("ArrowRight");
  140 |   await page.keyboard.press("ArrowRight");
  141 |   await expectSelectedCell(page, 2, 3, "soil");
  142 |   await expect(page.locator("#geometry-shift-value")).toContainText("Shift", {
  143 |     timeout: 15_000,
  144 |   });
```