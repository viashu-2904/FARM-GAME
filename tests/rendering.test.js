import assert from "node:assert/strict";
import test from "node:test";
import { createInitialGameState } from "../src/state/game-state.js";
import { renderGame } from "../src/rendering/canvas-renderer.js";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "../src/rendering/board-layout.js";

function createRecordingContext() {
  const calls = [];
  const context = new Proxy({}, {
    get(target, property) {
      if (property === "calls") {
        return calls;
      }
      if (!(property in target)) {
        target[property] = (...args) => calls.push([property, ...args]);
      }
      return target[property];
    },
    set(target, property, value) {
      target[property] = value;
      return true;
    },
  });
  return context;
}

test("Canvas frames draw the farm and never mutate simulation state", () => {
  const state = createInitialGameState();
  const initialState = JSON.parse(JSON.stringify(state));
  const context = createRecordingContext();
  const viewport = {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    pixelRatio: 1,
    backingWidth: LOGICAL_WIDTH,
    backingHeight: LOGICAL_HEIGHT,
  };

  renderGame(context, state, viewport, false, null, 0, false);
  const firstFrameCalls = context.calls.length;
  assert.ok(context.calls.some(([name, text]) => name === "fillText" && text === "SOURCE"));
  renderGame(context, state, viewport, false, null, 900, false);

  assert.ok(firstFrameCalls > 0);
  assert.ok(context.calls.length > firstFrameCalls);
  assert.deepEqual(state, initialState);
});
