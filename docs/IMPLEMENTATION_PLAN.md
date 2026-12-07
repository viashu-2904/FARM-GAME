# Farm Tactician (Strategy G0089) — Implementation Plan

## Repository baseline

The starting workspace has only three empty files: `index.html`, `game.js`, and
`style.css`. There is no package manifest, framework, build/test script, asset,
or existing game logic. The starter uses vanilla HTML, CSS, and JavaScript;
`index.html` loads `game.js` as a browser ES module. No dependency or build step
is required to open the placeholder scene.

## Proposed module boundaries

Keep the browser entry point thin and split gameplay into modules as each
delivery phase needs it:

| Module | Responsibility |
| --- | --- |
| `src/main.js` | Bootstrap and connect the game modules; eventual entry point |
| `src/state/game-state.js` | Authoritative run, level, turn, and farm state |
| `src/simulation/rules.js` | Deterministic turn resolution and gameplay rules |
| `src/levels/campaign.js` | Four level definitions, objectives, and unlocks |
| `src/rendering/canvas-renderer.js` | Draw the world and visual feedback on Canvas |
| `src/input/controls.js` | Translate pointer/keyboard input into game actions |
| `src/ui/hud.js` | DOM HUD, menus, status, and objective feedback |
| `src/audio/audio.js` | Sound effects/music lifecycle and user-controlled settings |
| `src/persistence/save-store.js` | Versioned local save/settings read and write |

`game.js` is the current minimal Canvas bootstrap, not a second gameplay system.
Move orchestration to `src/main.js` when the first modular gameplay phase is
implemented. Keep simulation independent of rendering, input, and browser
storage.

## Four-level campaign mapping

The original Level 1 and Level 2 briefs were not present in the starting
workspace. The mapping below is therefore a provisional campaign structure,
not a claim about missing brief details. When those briefs are supplied, carry
their exact mechanics, objectives, and constraints into the corresponding
campaign pair.

| Campaign level | Brief source | Provisional role |
| --- | --- | --- |
| 1 — First Furrow | Original Level 1 | Onboard the player to the core farm loop and a simple harvest goal. |
| 2 — Better Rows | Original Level 1 | Extend the same brief with a planning/efficiency objective. |
| 3 — Water's Edge | Original Level 2 | Introduce the second brief's distinct mechanic or constraint. |
| 4 — Final Harvest | Original Level 2 | Combine that brief's mechanics in a higher-pressure finale. |

## 25-phase delivery sequence

1. Confirm the original Level 1/2 briefs, target devices, and acceptance criteria.
2. Lock the core loop, controls, terminology, and accessibility requirements.
3. Define campaign progression, win/loss conditions, and level transitions.
4. Specify the state model and deterministic turn-resolution contract.
5. Establish the module boundaries and dependency direction.
6. Define level-data schemas and validate all four campaign entries.
7. Build the responsive Canvas scene, coordinate system, and camera policy.
8. Add farm-grid rendering and visual selection feedback.
9. Implement pointer/keyboard action mapping and input-state handling.
10. Add the HUD shell for resources, turn status, objectives, and feedback.
11. Implement the base farm actions and their validation rules.
12. Implement crop growth, harvest, and resource accounting.
13. Implement the Level 1 objective and completion/retry flow.
14. Implement the Level 2 objective using its confirmed original brief.
15. Implement the Level 3 objective using its confirmed original brief.
16. Implement the Level 4 finale and campaign completion flow.
17. Add tuning data and validate difficulty/progression across the campaign.
18. Add persistence for supported progress and player settings.
19. Add audio hooks, settings, and respectful browser audio activation.
20. Add tutorial/onboarding and contextual rule explanations.
21. Add pause, restart, level select, and other required menu states.
22. Test simulation rules, level objectives, and state transitions.
23. Test keyboard, pointer, responsive layout, and Canvas fallbacks.
24. Polish art/audio feedback, accessibility, and performance.
25. Run release checks, document controls, and package the playable build.

## Project status checklist

- [x] Inventory existing files and preserve the empty starter paths.
- [x] Establish a no-dependency vanilla browser entry point.
- [x] Start a responsive placeholder Canvas scene from `index.html`.
- [x] Define module responsibilities and a four-level brief mapping.
- [x] Record assumptions and the 25-phase sequence.
- [ ] Confirm and incorporate the original Level 1 and Level 2 briefs.
- [ ] Implement gameplay, campaign content, and automated tests.

## Assumptions

- Strategy G0089 is a single-screen, browser-based Canvas game with no
  framework or external runtime dependency.
- The four campaign levels are two progressive steps per original brief:
  Levels 1–2 derive from original Level 1, and Levels 3–4 derive from original
  Level 2.
- Farm actions, turn structure, resources, win/loss rules, art direction, and
  difficulty details remain unspecified until the source briefs are available.
- The current Canvas scene is scaffolding only; it does not represent finished
  gameplay or lock in the eventual visual design.
