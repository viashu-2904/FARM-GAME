import assert from "node:assert/strict";
import test from "node:test";
import { createAnimationLoop } from "../src/runtime/animation-loop.js";
import { isDebugModeAvailable } from "../src/runtime/debug-mode.js";

function createFrameScheduler() {
  let nextId = 1;
  const callbacks = new Map();
  return {
    callbacks,
    requestFrame(callback) {
      const id = nextId;
      nextId += 1;
      callbacks.set(id, callback);
      return id;
    },
    cancelFrame(id) {
      callbacks.delete(id);
    },
    runNext(timestamp) {
      const [id, callback] = callbacks.entries().next().value;
      callbacks.delete(id);
      callback(timestamp);
    },
  };
}

test("animation loop starts once, caps suspended-tab delta, and stops cleanly", () => {
  const scheduler = createFrameScheduler();
  const deltas = [];
  const loop = createAnimationLoop((timestamp, deltaMs) => {
    deltas.push([timestamp, deltaMs]);
  }, {
    requestFrame: scheduler.requestFrame,
    cancelFrame: scheduler.cancelFrame,
    maxDeltaMs: 200,
  });

  assert.equal(loop.start(), true);
  assert.equal(loop.start(), false);
  assert.equal(scheduler.callbacks.size, 1);
  scheduler.runNext(100);
  scheduler.runNext(10_000);
  assert.deepEqual(deltas, [[100, 0], [10_000, 200]]);
  assert.equal(scheduler.callbacks.size, 1);
  assert.equal(loop.stop(), true);
  assert.equal(loop.stop(), false);
  assert.equal(scheduler.callbacks.size, 0);
});

test("animation loop resets its clock after visibility suspension", () => {
  const scheduler = createFrameScheduler();
  const deltas = [];
  const loop = createAnimationLoop((timestamp, deltaMs) => {
    deltas.push(deltaMs);
  }, {
    requestFrame: scheduler.requestFrame,
    cancelFrame: scheduler.cancelFrame,
  });

  loop.start();
  scheduler.runNext(10);
  loop.resetClock();
  scheduler.runNext(20_000);
  assert.deepEqual(deltas, [0, 0]);
  loop.stop();
});

test("animation loop rejects invalid callbacks and delta caps", () => {
  assert.throws(() => createAnimationLoop(null), /frame callback/);
  assert.throws(
    () => createAnimationLoop(() => {}, { maxDeltaMs: Number.POSITIVE_INFINITY }),
    /delta cap/,
  );
});

test("debug controls are available only by opt-in on loopback hosts", () => {
  assert.equal(isDebugModeAvailable({ hostname: "localhost", search: "?debug=1" }), true);
  assert.equal(isDebugModeAvailable({ hostname: "127.0.0.1", search: "?debug=1" }), true);
  assert.equal(isDebugModeAvailable({ hostname: "[::1]", search: "?debug=1" }), true);
  assert.equal(isDebugModeAvailable({ hostname: "farm.example", search: "?debug=1" }), false);
  assert.equal(isDebugModeAvailable({ hostname: "localhost", search: "" }), false);
  assert.equal(isDebugModeAvailable(null), false);
});
