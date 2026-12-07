import assert from "node:assert/strict";
import test from "node:test";
import {
  advanceLevelOneTutorial,
  beginLevelOneTutorial,
  createLevelOneTutorial,
  hideLevelOneTutorial,
  LEVEL_ONE_TUTORIAL_STEPS,
  resetLevelOneTutorial,
  showLevelOneTutorial,
} from "../src/tutorial/level-one-tutorial.js";

test("the tutorial advances only on matching successful gameplay events", () => {
  let tutorial = beginLevelOneTutorial(createLevelOneTutorial());
  assert.equal(advanceLevelOneTutorial(tutorial, { type: "CROP_PLANTED" }), tutorial);

  tutorial = advanceLevelOneTutorial(tutorial, {
    type: "CROP_SELECTED",
    cropId: "turnip",
  });
  assert.equal(tutorial.stepIndex, 1);
  assert.equal(advanceLevelOneTutorial(tutorial, {
    type: "CROP_PLANTED",
    cropId: "bean",
    tileId: "tile-1-2",
  }), tutorial);

  tutorial = advanceLevelOneTutorial(tutorial, {
    type: "CROP_PLANTED",
    cropId: "turnip",
    tileId: "tile-1-2",
  });
  assert.equal(tutorial.stepIndex, 2);
  assert.equal(advanceLevelOneTutorial(tutorial, {
    type: "CROP_CONNECTED",
    tileId: "tile-1-2",
  }), tutorial);

  tutorial = advanceLevelOneTutorial(tutorial, {
    type: "IRRIGATION_PATTERN_SELECTED",
    pattern: "single",
  });
  tutorial = advanceLevelOneTutorial(tutorial, {
    type: "CROP_CONNECTED",
    tileId: "tile-1-2",
  });
  tutorial = advanceLevelOneTutorial(tutorial, {
    type: "CROP_MATURED",
    tileId: "tile-1-2",
  });
  assert.equal(tutorial.stepIndex, 5);
  assert.equal(advanceLevelOneTutorial(tutorial, {
    type: "CROP_HARVESTED",
    cropId: "bean",
    tileId: "tile-1-2",
  }), tutorial);

  tutorial = advanceLevelOneTutorial(tutorial, {
    type: "CROP_HARVESTED",
    cropId: "turnip",
    tileId: "tile-1-2",
  });
  assert.equal(tutorial.completed, true);
  assert.equal(tutorial.stepIndex, LEVEL_ONE_TUTORIAL_STEPS.length);
  assert.equal(advanceLevelOneTutorial(tutorial, {
    type: "CROP_SELECTED",
    cropId: "bean",
  }), tutorial);
});

test("the guide can be dismissed, reopened, and restarted", () => {
  const active = beginLevelOneTutorial(createLevelOneTutorial());
  const dismissed = hideLevelOneTutorial(active);
  assert.equal(dismissed.visible, false);
  assert.equal(showLevelOneTutorial(dismissed).visible, true);

  const replayed = resetLevelOneTutorial();
  assert.equal(replayed.visible, true);
  assert.equal(replayed.stepIndex, 0);
  assert.equal(replayed.completed, false);
});
