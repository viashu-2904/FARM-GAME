/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   description: string,
 *   rows: number,
 *   columns: number,
 *   grid: readonly string[],
 *   terrainMap: readonly (readonly string[])[],
 *   waterSource: { row: number, column: number },
 *   startingWater: number,
 *   waterCapacity: number,
 *   startingSeeds: number,
 *   seedCapacity: number,
 *   availableCrops: readonly string[],
 *   objective: {
 *     type: "harvest-score" | "mixed-harvest",
 *     targetScore: number,
 *     description: string,
 *     requiredCrops?: readonly { cropId: string, count: number }[],
 *     requiredHarvestTiles?: readonly { tileId: string, count: number, label: string }[]
 *   },
 *   timer: { enabled: boolean, durationMs: number },
 *   geometryHazards: readonly { kind: string, terrain: string, cells: readonly (readonly [number, number])[], description: string }[],
 *   geometryShift: { intervalMs: number, warningMs: number, phases: readonly { name: string, cells: readonly (readonly [number, number])[] }[] } | null,
 *   difficulty: {
 *     label: string,
 *     irrigationSetupCost: number,
 *     channelWaterPerSecond: number,
 *     hazardIntervalMs: number,
 *     hazardWaterLoss: number
 *   }
 * }} LevelConfig
 */

export const TERRAIN = Object.freeze({
  SOIL: "soil",
  FERTILE_SOIL: "fertile-soil",
  DRY: "dry",
  WATER_SOURCE: "water-source",
  IRRIGATION_CHANNEL: "irrigation-channel",
  BOUNDARY: "boundary",
  OBSTACLE: "obstacle",
});

const TERRAIN_BY_SYMBOL = Object.freeze({
  ".": TERRAIN.SOIL,
  "+": TERRAIN.FERTILE_SOIL,
  "~": TERRAIN.DRY,
  S: TERRAIN.WATER_SOURCE,
  C: TERRAIN.IRRIGATION_CHANNEL,
  "#": TERRAIN.BOUNDARY,
  X: TERRAIN.OBSTACLE,
});

function defineLevel(config) {
  const { grid, waterSource, geometryHazards } = config;
  const geometryShift = config.geometryShift || null;
  const columns = grid[0]?.length || 0;
  if (
    grid.length === 0
    || columns === 0
    || grid.some((row) => row.length !== columns)
  ) {
    throw new TypeError(`Level ${config.id} must define a non-empty rectangular grid.`);
  }

  const terrainMap = grid.map((row, rowIndex) => [...row].map((symbol, columnIndex) => {
    const terrain = TERRAIN_BY_SYMBOL[symbol];
    if (!terrain) {
      throw new TypeError(`Unknown terrain symbol "${symbol}" in ${config.id} at ${rowIndex},${columnIndex}.`);
    }
    return terrain;
  }));
  const sourceCells = [];
  terrainMap.forEach((row, rowIndex) => row.forEach((terrain, columnIndex) => {
    if (terrain === TERRAIN.WATER_SOURCE) {
      sourceCells.push({ row: rowIndex, column: columnIndex });
    }
  }));
  if (
    sourceCells.length !== 1
    || sourceCells[0].row !== waterSource.row
    || sourceCells[0].column !== waterSource.column
  ) {
    throw new TypeError(`Level ${config.id} must mark its single water source in the grid.`);
  }

  for (const hazard of geometryHazards) {
    for (const [row, column] of hazard.cells) {
      if (terrainMap[row]?.[column] !== hazard.terrain) {
        throw new TypeError(`Geometry hazard in ${config.id} does not match terrain at ${row},${column}.`);
      }
    }
  }

  const requiredCrops = config.objective.requiredCrops || [];
  const requiredCropIds = new Set();
  if (config.objective.type === "mixed-harvest" && requiredCrops.length < 2) {
    throw new TypeError(`Mixed-harvest objective in ${config.id} needs at least two crop requirements.`);
  }
  for (const requirement of requiredCrops) {
    if (
      !config.availableCrops.includes(requirement.cropId)
      || !Number.isInteger(requirement.count)
      || requirement.count <= 0
      || requiredCropIds.has(requirement.cropId)
    ) {
      throw new TypeError(`Invalid required crop in ${config.id}: ${requirement.cropId}.`);
    }
    requiredCropIds.add(requirement.cropId);
  }

  const requiredHarvestTiles = config.objective.requiredHarvestTiles || [];
  const requiredHarvestTileIds = new Set();
  for (const requirement of requiredHarvestTiles) {
    const coordinates = /^tile-(\d+)-(\d+)$/.exec(requirement.tileId);
    const row = coordinates ? Number(coordinates[1]) : -1;
    const column = coordinates ? Number(coordinates[2]) : -1;
    if (
      !coordinates
      || !Number.isInteger(requirement.count)
      || requirement.count <= 0
      || !requirement.label
      || ![TERRAIN.SOIL, TERRAIN.FERTILE_SOIL].includes(terrainMap[row]?.[column])
      || requiredHarvestTileIds.has(requirement.tileId)
    ) {
      throw new TypeError(`Invalid required harvest tile in ${config.id}: ${requirement.tileId}.`);
    }
    requiredHarvestTileIds.add(requirement.tileId);
  }

  if (geometryShift !== null) {
    if (
      !Number.isInteger(geometryShift.intervalMs)
      || geometryShift.intervalMs <= 0
      || !Number.isInteger(geometryShift.warningMs)
      || geometryShift.warningMs <= 0
      || geometryShift.warningMs >= geometryShift.intervalMs
      || geometryShift.phases.length < 2
    ) {
      throw new TypeError(`Level ${config.id} has an invalid geometry-shift schedule.`);
    }

    for (const phase of geometryShift.phases) {
      if (!phase.name || phase.cells.length === 0) {
        throw new TypeError(`Geometry-shift phases in ${config.id} need a name and at least one cell.`);
      }
      const phaseCells = new Set();
      for (const [row, column] of phase.cells) {
        const key = `${row},${column}`;
        if (
          !Number.isInteger(row)
          || !Number.isInteger(column)
          || ![TERRAIN.SOIL, TERRAIN.FERTILE_SOIL].includes(terrainMap[row]?.[column])
          || phaseCells.has(key)
        ) {
          throw new TypeError(`Invalid geometry-shift cell in ${config.id} at ${key}.`);
        }
        phaseCells.add(key);
      }
    }
  }

  return Object.freeze({
    ...config,
    rows: grid.length,
    columns,
    grid: Object.freeze([...grid]),
    terrainMap: Object.freeze(terrainMap.map((row) => Object.freeze(row))),
    waterSource: Object.freeze({ ...waterSource }),
    availableCrops: Object.freeze([...config.availableCrops]),
    objective: Object.freeze({
      ...config.objective,
      ...(requiredCrops.length > 0
        ? { requiredCrops: Object.freeze(requiredCrops.map((requirement) => Object.freeze({ ...requirement }))) }
        : {}),
      ...(requiredHarvestTiles.length > 0
        ? {
          requiredHarvestTiles: Object.freeze(
            requiredHarvestTiles.map((requirement) => Object.freeze({ ...requirement })),
          ),
        }
        : {}),
    }),
    timer: Object.freeze({ ...config.timer }),
    geometryShift: geometryShift === null
      ? null
      : Object.freeze({
        ...geometryShift,
        phases: Object.freeze(geometryShift.phases.map((phase) => Object.freeze({
          ...phase,
          cells: Object.freeze(phase.cells.map((cell) => Object.freeze([...cell]))),
        }))),
      }),
    geometryHazards: Object.freeze(geometryHazards.map((hazard) => Object.freeze({
      ...hazard,
      cells: Object.freeze(hazard.cells.map((cell) => Object.freeze([...cell]))),
    }))),
    difficulty: Object.freeze({ ...config.difficulty }),
  });
}

/** @type {ReadonlyArray<Readonly<LevelConfig>>} */
export const CAMPAIGN_LEVELS = Object.freeze([
  defineLevel({
    id: "first-furrow",
    name: "First Furrow",
    description: "Learn to plant, irrigate, and harvest.",
    grid: [
      "######",
      "S.+X.#",
      "#.+~.#",
      "#.++.#",
    ],
    waterSource: { row: 1, column: 0 },
    startingWater: 40,
    waterCapacity: 40,
    startingSeeds: 8,
    seedCapacity: 8,
    availableCrops: ["turnip", "bean"],
    objective: {
      type: "harvest-score",
      targetScore: 8,
      description: "Harvest one crop to earn at least 8 points.",
    },
    timer: { enabled: false, durationMs: 0 },
    geometryHazards: [
      {
        kind: "boulder",
        terrain: TERRAIN.OBSTACLE,
        cells: [[1, 3]],
        description: "A central boulder blocks direct channel placement.",
      },
      {
        kind: "dry-patch",
        terrain: TERRAIN.DRY,
        cells: [[2, 3]],
        description: "Dry ground cannot carry an irrigation channel.",
      },
    ],
    difficulty: {
      label: "Gentle",
      irrigationSetupCost: 2,
      channelWaterPerSecond: 0.1,
      hazardIntervalMs: 15000,
      hazardWaterLoss: 0,
    },
  }),
  defineLevel({
    id: "better-rows",
    name: "Better Rows",
    description: "A shifting gate alternates between the inner lanes; watch its countdown before routing water.",
    grid: [
      "#######",
      "S.+X..#",
      "#.+..+#",
      "#X.X+.#",
      "#.++..#",
    ],
    waterSource: { row: 1, column: 0 },
    startingWater: 36,
    waterCapacity: 36,
    startingSeeds: 10,
    seedCapacity: 10,
    availableCrops: ["turnip", "bean", "melon"],
    objective: {
      type: "harvest-score",
      targetScore: 61,
      description: "Harvest 61 points, including one crop from the lower bed after the gate opens.",
      requiredHarvestTiles: [
        { tileId: "tile-3-2", count: 1, label: "Lower bed (4,3)" },
      ],
    },
    timer: { enabled: true, durationMs: 45000 },
    geometryHazards: [
      {
        kind: "broken-wall",
        terrain: TERRAIN.OBSTACLE,
        cells: [[1, 3], [3, 1], [3, 3]],
        description: "The wall blocks the lower-left detour, leaving the shifting central gate as the safe passage between beds.",
      },
    ],
    geometryShift: {
      intervalMs: 15000,
      warningMs: 4000,
      phases: [
        { name: "Inner gate", cells: [[2, 2]] },
        { name: "Center gate", cells: [[2, 3]] },
      ],
    },
    difficulty: {
      label: "Routing",
      irrigationSetupCost: 2,
      channelWaterPerSecond: 0.12,
      hazardIntervalMs: 18000,
      hazardWaterLoss: 1,
    },
  }),
  defineLevel({
    id: "waters-edge",
    name: "Water's Edge",
    description: "Choose north (short) or south (long) around the ridge; no timer.",
    grid: [
      "########",
      "#.+..+S#",
      "#.+XXXC#",
      "#.+X+X.#",
      "#..+...#",
      "########",
    ],
    waterSource: { row: 1, column: 6 },
    startingWater: 32,
    waterCapacity: 32,
    startingSeeds: 6,
    seedCapacity: 6,
    availableCrops: ["turnip", "bean", "melon"],
    objective: {
      type: "mixed-harvest",
      targetScore: 52,
      requiredCrops: [
        { cropId: "turnip", count: 1 },
        { cropId: "bean", count: 1 },
        { cropId: "melon", count: 1 },
      ],
      description: "Harvest 1 Turnip, 1 Bean, and 1 Melon (52 points).",
    },
    timer: { enabled: false, durationMs: 0 },
    geometryHazards: [
      {
        kind: "stone-ridge",
        terrain: TERRAIN.OBSTACLE,
        cells: [[2, 3], [2, 4], [2, 5], [3, 3], [3, 5]],
        description: "The stone ridge and blocked east cells force a choice between the shorter north route and longer south bend.",
      },
    ],
    difficulty: {
      label: "Water discipline",
      irrigationSetupCost: 2.5,
      channelWaterPerSecond: 0.12,
      hazardIntervalMs: 20000,
      hazardWaterLoss: 1,
    },
  }),
  defineLevel({
    id: "final-harvest",
    name: "Final Harvest",
    description: "Briefing: The upper and east gates alternate every 15s with a 5s warning. Take the clear south bend and finish before the 42s clock and water levy.",
    grid: [
      "#######",
      "SCX..+#",
      ".....+#",
      "..X#.+#",
      "....+.#",
      "....+.#",
      "#######",
    ],
    waterSource: { row: 1, column: 0 },
    startingWater: 38,
    waterCapacity: 38,
    startingSeeds: 9,
    seedCapacity: 9,
    availableCrops: ["turnip", "bean", "melon"],
    objective: {
      type: "mixed-harvest",
      targetScore: 66,
      requiredCrops: [
        { cropId: "turnip", count: 1 },
        { cropId: "bean", count: 2 },
        { cropId: "melon", count: 1 },
      ],
      description: "Harvest 1 Turnip, 2 Beans, and 1 Melon for at least 66 points.",
    },
    timer: { enabled: true, durationMs: 42000 },
    geometryHazards: [
      {
        kind: "maze-rocks",
        terrain: TERRAIN.OBSTACLE,
        cells: [[1, 2], [3, 2]],
        description: "The rock wall forces irrigation through a constrained outer route.",
      },
    ],
    geometryShift: {
      intervalMs: 15000,
      warningMs: 5000,
      phases: [
        { name: "Upper gate", cells: [[2, 1]] },
        { name: "East gate", cells: [[2, 4]] },
      ],
    },
    difficulty: {
      label: "Mastery",
      irrigationSetupCost: 3,
      channelWaterPerSecond: 0.15,
      hazardIntervalMs: 12000,
      hazardWaterLoss: 1,
    },
  }),
]);
