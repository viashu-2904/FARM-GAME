export const LEVEL_ONE_TUTORIAL_STEPS = Object.freeze([
  Object.freeze({
    id: "choose-crop",
    title: "Choose a crop",
    instructions: "Choose Turnip for quick, low-water growth or Bean for a slower, higher-yield harvest.",
  }),
  Object.freeze({
    id: "plant-crop",
    title: "Plant your crop",
    instructions: "Choose Plant and place your crop on an empty bed. The fertile soil beside the source is an easy first plot.",
  }),
  Object.freeze({
    id: "choose-pattern",
    title: "Choose a channel pattern",
    instructions: "Select Channel, then choose Single tile or Route. A single channel beside the source is enough here.",
  }),
  Object.freeze({
    id: "connect-water",
    title: "Connect the water",
    instructions: "Place a channel that reaches both the source and your crop. This step completes when the crop is connected.",
  }),
  Object.freeze({
    id: "wait-for-growth",
    title: "Wait for growth",
    instructions: "Keep the channel connected. Watch the crop grow; this step completes when it is ripe.",
  }),
  Object.freeze({
    id: "harvest-crop",
    title: "Harvest your crop",
    instructions: "Click the ripe crop or choose Harvest to collect its yield and complete the level.",
  }),
]);

export function createLevelOneTutorial() {
  return {
    stepIndex: 0,
    selectedCropId: null,
    plantedCropId: null,
    plantedTileId: null,
    active: false,
    visible: false,
    completed: false,
  };
}

export function beginLevelOneTutorial(tutorial) {
  if (tutorial.completed) {
    return { ...tutorial, active: false, visible: false };
  }
  return { ...tutorial, active: true, visible: true };
}

export function resetLevelOneTutorial() {
  return { ...createLevelOneTutorial(), active: true, visible: true };
}

export function hideLevelOneTutorial(tutorial) {
  return tutorial.visible ? { ...tutorial, visible: false } : tutorial;
}

export function showLevelOneTutorial(tutorial) {
  return { ...tutorial, visible: true };
}

export function advanceLevelOneTutorial(tutorial, event) {
  if (tutorial.completed) {
    return tutorial;
  }

  if (
    event.type === "CROP_SELECTED"
    && typeof event.cropId === "string"
    && event.cropId.length > 0
  ) {
    if (tutorial.stepIndex === 0) {
      return {
        ...tutorial,
        stepIndex: 1,
        selectedCropId: event.cropId,
      };
    }
    if (tutorial.stepIndex === 1) {
      return { ...tutorial, selectedCropId: event.cropId };
    }
  }

  if (
    tutorial.stepIndex === 1
    && event.type === "CROP_PLANTED"
    && event.cropId === tutorial.selectedCropId
    && typeof event.tileId === "string"
  ) {
    return {
      ...tutorial,
      stepIndex: 2,
      plantedCropId: event.cropId,
      plantedTileId: event.tileId,
    };
  }

  if (
    tutorial.stepIndex === 2
    && event.type === "IRRIGATION_PATTERN_SELECTED"
    && ["single", "route"].includes(event.pattern)
  ) {
    return { ...tutorial, stepIndex: 3 };
  }

  if (
    tutorial.stepIndex === 3
    && event.type === "CROP_CONNECTED"
    && event.tileId === tutorial.plantedTileId
  ) {
    return { ...tutorial, stepIndex: 4 };
  }

  if (
    tutorial.stepIndex === 4
    && event.type === "CROP_MATURED"
    && event.tileId === tutorial.plantedTileId
  ) {
    return { ...tutorial, stepIndex: 5 };
  }

  if (
    tutorial.stepIndex === 5
    && event.type === "CROP_HARVESTED"
    && event.tileId === tutorial.plantedTileId
    && event.cropId === tutorial.plantedCropId
  ) {
    return {
      ...tutorial,
      stepIndex: LEVEL_ONE_TUTORIAL_STEPS.length,
      active: false,
      completed: true,
    };
  }

  return tutorial;
}
