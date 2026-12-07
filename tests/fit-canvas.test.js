import assert from "node:assert/strict";
import test from "node:test";
import { fitCanvasToViewport } from "../src/rendering/fit-canvas.js";

test("fits the logical scene proportionally in a wider viewport", () => {
  const viewport = fitCanvasToViewport(1200, 600, 960, 540);

  assert.equal(viewport.scale, 600 / 540);
  assert.ok(Math.abs(viewport.offsetX - 66.6666666667) < 1e-8);
  assert.equal(viewport.offsetY, 0);
});

test("letterboxes a narrow viewport without distorting the scene", () => {
  const viewport = fitCanvasToViewport(400, 600, 960, 540);

  assert.equal(viewport.scale, 400 / 960);
  assert.equal(viewport.offsetX, 0);
  assert.equal(viewport.offsetY, 187.5);
  assert.equal(960 * viewport.scale, 400);
  assert.equal(540 * viewport.scale, 225);
});

test("rejects zero or non-finite dimensions", () => {
  assert.throws(() => fitCanvasToViewport(0, 600, 960, 540), RangeError);
  assert.throws(() => fitCanvasToViewport(400, Number.NaN, 960, 540), RangeError);
});
