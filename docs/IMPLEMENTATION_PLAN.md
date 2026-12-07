# Farm Tactician (Strategy G0089) — Implementation Plan

## Repository baseline

At project start, the workspace had three empty files: `index.html`, `game.js`,
and `style.css`, with no package manifest, framework, assets, or game logic.
The shipped app uses vanilla HTML, CSS, and JavaScript with no framework or
runtime dependencies. `index.html` loads `game.js` as a browser ES module. A
small Node-based static server supports `npm run dev`. `npm run build` creates
`dist/` as a static production package; no bundler is used.

## Running and testing the shell

Install Node.js 20+ and npm, then run `npm install` and `npm run dev` from the
project root and open `http://127.0.0.1:4173`. Run the Canvas viewport,
coordinate conversion, crop-data, placement, state-transition, runtime, and
simulation unit tests with `npm test`.
Tests use Node's built-in `node:test` runner, require no browser, and cover
water spending/refunds, crop growth and harvest eligibility, collisions,
irrigation connectivity, geometry shifts, timer/outcome boundaries, scoring,
campaign unlocks, and full restart resets.
The Canvas uses a logical resolution of 960×540 and scales uniformly into the
available stage; its backing bitmap follows the display size and device pixel
ratio for crisp rendering. For browser tests, install Playwright Chromium with
`npx playwright install chromium` and run `npm run test:e2e`. The browser suite
covers the real-control four-level journey, saved progress, corrupt-save
fallback, local-only debug mode, offline play after initial page load, and
browser console/network diagnostics. `npm run lint` checks JavaScript syntax
and `npm run build` packages the static root files and `src/` modules.

## Module structure and current implementation

The active shell now uses these boundaries. State objects and level data use
JSDoc typedefs as their documented JavaScript data contract:

| Module | Responsibility |
| --- | --- |
| `game.js` | Browser entry point, fixed-step simulation, UI/input wiring, lifecycle handling, and module composition |
| `src/runtime/animation-loop.js` | Single-start requestAnimationFrame loop, bounded frame delta, and safe stop/reset |
| `src/runtime/debug-mode.js` | Restrict diagnostic controls to explicit localhost opt-in |
| `src/state/game-state.js` | Documented state, tile/crop/resource types, and centralized phase transitions |
| `src/simulation/rules.js` | Player action rules and deterministic timer, growth, water, and hazard updates |
| `src/simulation/placement.js` | Placement eligibility, orthogonal irrigation routing, and crop connectivity |
| `src/simulation/geometry.js` | Apply scheduled terrain phases and recompute irrigation after a gate shift |
| `src/simulation/scoring.js` | Deterministic final-score breakdown and immutable outcome snapshots |
| `src/levels/campaign.js` | Validated four-level registry: grids, sources, crops, objectives, timers, geometry hazards, and difficulty |
| `src/levels/crops.js` | Data-driven crop costs, growth, water/drought rules, and visual stages |
| `src/tutorial/level-one-tutorial.js` | Level 1 tutorial steps and event-gated progression |
| `src/rendering/board-layout.js` | Logical grid geometry, bounds, and grid/canvas coordinate conversion |
| `src/rendering/canvas-renderer.js` | Read-only Canvas rendering with cached per-level tile bounds and neighbor indices |
| `src/rendering/fit-canvas.js` | Uniform viewport fit calculation |
| `src/input/controls.js` | Screen/grid conversion, pointer-to-tile mapping, and tool action creation |
| `src/ui/hud.js` | State-driven level, resource, crop, selection, and control displays |
| `src/audio/audio.js` | User-enabled synthesized action cues via the Web Audio API |
| `src/persistence/campaign-progress.js` | Versioned local progress validation, completed-level records, unlocks, and best final scores |

Simulation is independent of Canvas, DOM, input, and browser storage. The
50ms fixed step is fed by a bounded animation-frame accumulator; frame deltas
are capped at 250ms. The animation loop starts only once, stops while the
document is hidden or unloaded, and resets its clock on visibility restoration.
Only the `PLAYING` phase advances simulation; pause and terminal phases reject
gameplay actions. The Canvas renderer receives state but never changes it, and
reuses cached level geometry rather than allocating tile bounds and neighbor
lists on each frame.

The HUD keeps the level objective, score progress, water, timer, crop counts,
and current crop/tool selection visible around the board. Crop and tool buttons,
pause/resume, restart, sound, and the field guide are wired to game actions.
The sound toggle opts into short synthesized effects after the user's click.
Planting, irrigation, crop growth and maturity, harvest, gate warnings, wins,
and losses each have distinct restrained cues; muting also silences active
tones. The Canvas uses original drawn terrain, crop silhouettes, irrigation
channels, selection marks, telegraphs, and harvest feedback, with text/symbol
labels and texture so important states are not color-only. Water, crop, and
harvest animations are render-only and freeze into static states when reduced
motion is requested. The help dialog documents mouse, touch, keyboard,
irrigation, and crop rules.

The layout keeps the board and controls within one viewport, compacts the HUD
and palettes at narrow widths, and keeps the Canvas aspect ratio uniform.
Keyboard board navigation announces selected tile coordinates and terrain;
planting, harvesting, crop maturity/failure, low water, gate warnings, pause,
and results are announced through a dedicated polite live region. Timer urgency
and low-water states also have text indicators rather than color-only cues.

The campaign registry gives each level an independent grid, water source and
budget, crop list, score or mixed-harvest objective, timer policy, geometry
hazards, and difficulty tuning. Obstacles and dry terrain in the grid create
level-specific routing constraints. A successful objective unlocks the
following level, or completes the campaign after Level 4;
level selection is disabled during an active or paused season, while unlocked
levels remain replayable from the picker. Best scores and the highest unlocked
level are retained in versioned local storage. The main-menu Reset progress
action requires confirmation and saves the locked-first-level baseline, clearing
completion records and best scores. Storage access, parsing, and save failures
are reported in the HUD; the current session continues with in-memory progress.
Restart and retry rebuild the selected level from its initial configuration,
including crops, resources, score, timer, geometry schedule, and input
selections. Saved data is validated; corrupt or inaccessible storage falls
back to fresh in-memory progress rather than crashing the game.

First Furrow is a no-countdown, low-pressure tutorial room. It starts with 40
water and a source but no irrigation channel, has no periodic water loss, and
requires only one 8-point harvest to win. Its boulder and dry patch are fixed;
the board geometry does not shift. A dismissible on-board guide teaches crop
selection, planting, pattern selection, water connection, growth, and harvest.
Each step advances only after the corresponding successful input or observed
simulation state (including an actual connected crop and a mature crop). The
guide can be replayed from the field guide; restarting the level resets its
gameplay lesson.

Better Rows adds a shifting gate to the crop-and-irrigation loop. The gate
alternates between two inner-lane cells every 15 seconds, with a four-second
countdown and highlighted destination lane. Empty cells become blocking terrain;
channels in the destination lane are temporarily blocked and irrigation
connectivity is recomputed, while planted crops stay protected. A fixed wall
closes the lower-left detour, so the 45-second, 36-water season asks for 61
harvest points and requires one harvest from lower-bed plot `(4,3)` (one-based
coordinates) after the gate opens. The score and plot requirements are visible
in the HUD. A planned two-melon/lower-turnip harvest wins before the second
water levy. Pausing freezes both the season timer and gate schedule.

Water's Edge introduces a required mixed harvest: one Turnip, one Bean, and
one Melon for 52 points. The objective and live crop counts are visible before
the season starts. Six starting seeds exactly cover that mix; a Turnip-only
harvest cannot reach the score goal. A stone ridge splits the beds, with a
five-channel north route costing 12.5 setup water and a six-channel south route
costing 15. Both routes can complete the objective with the 32-water budget;
the longer path leaves less room for delays and the one-water levy every 20
seconds. The starting channel irrigates only one empty plot, so extending the
network is required to meet the mixed objective. There is no countdown, so the
challenge is water and route planning rather than reflexes.

Final Harvest is the campaign mastery challenge. It requires one Turnip, two
Beans, and one Melon for 66 points, under a 42-second countdown with 38 water.
Compared with Water's Edge's untimed three-crop objective, it adds a fourth
harvest, a tighter water budget, and a shifting gate.
The upper gate and east gate alternate every 15 seconds with a five-second
warning; the five-channel lower route remains connected across the shift.
Channels cost 3 water each to place, six connected channels use 0.15 water per
second, and the water levy removes 1 every 12 seconds.

Verified strategy: in the initial gate phase, place a Route ending at
`tile-4-2`. It lays five channels for 15 water. Plant a Turnip at `tile-3-1`,
a Bean at `tile-4-3`, a Melon at `tile-5-0`, and a second Bean at `tile-5-1`.
Allow four seconds for setup, grow for nine seconds, then let the first gate
shift occur at 15 seconds. All four crops are mature, the route remains
connected, 1 water remains after the levy, and harvesting wins with 27 seconds
left. Water accounting is 38 - 15 setup - 13.5 channel upkeep - 7.5 crop
growth - 1 levy = 1. This strategy is exercised by the Level 4 simulation test.

## Scoring, outcomes, and results

The HUD objective meter tracks harvested crop yield. Level completion also
checks the required crop mix (Levels 3–4) and required lower-bed harvest (Level
2); the full requirements are shown before and during play. A terminal result
uses this formula:

`final = harvest yield + 25 objective points on a win + floor(20 × water remaining ÷ water capacity) + whole seconds remaining on a timed win`

Losses receive no objective or time bonus, but retain any water-efficiency
bonus. Help and the results panel expose each score component. The outcome
snapshot also records crop harvest counts, water used/remaining, and time
remaining. Best-score storage uses final scores; a separate completed-level
record backs campaign unlocks so a high-scoring loss can never unlock a level.

Timed levels end when their countdown reaches zero. Any level also ends when
no viable crop remains and the seed supply is exhausted; an empty water tank
alone is not a loss while seeds remain, because stored moisture may still
support a crop. Remaining live crops can mature or be harvested before
resource exhaustion is declared. Result actions provide retry/replay, next level or
campaign finish, level selection, and return to the main menu as appropriate.
Gameplay input remains disabled in all outcome phases.

Pointer input uses primary `pointerdown` events, with touch's default follow-up
behavior prevented; it does not register parallel click/touch handlers. With
the board or page focused, **1–4** select tools, **5–7** select crops,
**Space/P** pause or resume, and **R** opens restart confirmation. Diagnostics
are hidden and disabled except on localhost with the explicit `?debug=1` query;
there **D** or the Debug button toggles the overlay. On the focused board,
arrows move the tile cursor and **Enter**
acts. **Escape** closes an open dialog or pauses a running season.
Focused buttons retain normal browser Enter/Space activation. Restart cancel
and Escape preserve the current season; only confirmation resets it.

The board data supports soil, fertile soil, dry ground, water sources,
irrigation channels, boundaries, and obstacles. Crop and channel placement use
shared occupancy checks. Channels connect only through orthogonal channel/source
neighbors; source, dry, boundary, obstacle, and occupied cells cannot hold a
crop or channel. On localhost with `?debug=1`, **D** or the debug toggle
inspects cell coordinates, placement eligibility, occupancy, and channel
connectivity.

The crop palette shows seed cost, water use per full growth cycle, and yield.
Crop definitions supply growth time, drought tolerance, visual stages, and
score; each level registry entry supplies crop availability. Each crop moves
through planted, growing, mature, and withered states. Irrigated growth
consumes water in proportion to progress;
stored moisture supports growth for the crop's drought tolerance, after which
the crop withers and cannot yield. Any unmet irrigation demand draws on that
moisture and adds drought stress; sufficient irrigation resets the stress.
Mature crops are outlined and marked ripe; clicking one or using the Harvest
tool awards its defined score and clears the tile. The Harvest tool clears a
withered crop without a yield. Hovering a crop shows its lifecycle and water
status in the instruction region. The starting seed stock limits planting,
and crops unavailable in the selected level are disabled. Mouse/touch
selects and plants crops; keyboard users can navigate buttons with Tab/arrow
keys, focus the board, move with arrows, and act with **Enter**. Pressing the
selected crop's shortcut again deselects it.

Each level has a finite water budget and capacity. Placing an irrigation
channel spends its displayed setup cost once; each connected channel then uses
water per second, irrigated crop growth spends its displayed per-cycle amount
in proportion to progress, and periodic hazards apply their configured loss.
Water never drops below zero, unaffordable channel placement is rejected, and
the HUD shows available/maximum water in every game phase.

Irrigation has two placement patterns: **Single tile** places one channel on
the selected empty soil/fertile-soil cell; **Route** uses deterministic
breadth-first search to preview and place the shortest orthogonal path from
the water source's connected channel network to the selected cell. Existing
channels may be traversed without being charged again. Ties are resolved by
row-major source/network cells, then north, south, west, and east neighbors.
Crops receive irrigation only when orthogonally adjacent to a channel
connected to the source; diagonal contact never connects. Soil and fertile soil
can carry a route, while crops, dry ground, obstacles, boundaries, and other
occupied cells block it. Route placement is atomic and charges the setup cost
once per newly placed channel. Removing a channel restores its underlying soil
type, recomputes network connectivity, stops upkeep for disconnected channels,
and refunds no setup water. The UI previews every affected route tile and its
total water cost.

## Four-level campaign mapping

The original source documents were not present in the starting workspace; the
current Level 1–4 requests define the campaign roles and acceptance criteria.

| Campaign level | Brief source | Role |
| --- | --- | --- |
| 1 — First Furrow | Original Level 1 | Onboard the player to the core farm loop and a simple harvest goal. |
| 2 — Better Rows | Current Level 2 request | Add a telegraphed shifting gate and countdown to the crop/irrigation loop. |
| 3 — Water's Edge | Current Level 3 request | Require a three-crop harvest and a deliberate choice between a shorter and longer water route. |
| 4 — Final Harvest | Current Level 4 request | Master the crop mix, constrained routing, shifting geometry, limited water, and strict countdown. |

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
14. Implement Level 2's supplied shifting-geometry and countdown requirements.
15. Implement Level 3's supplied mixed-crop objective and route trade-offs.
16. Implement the Level 4 mastery challenge, consistent scoring, explicit outcomes, and campaign results flow.
17. Add tuning data and validate difficulty/progression across the campaign.
18. Add persistence for supported progress and player settings.
19. Add audio hooks, settings, and respectful browser audio activation.
20. Add tutorial/onboarding and contextual rule explanations.
21. Add pause, restart, level select, and other required menu states.
22. Test simulation rules, level objectives, and state transitions.
23. Test keyboard, pointer, responsive layout, and Canvas fallbacks.
24. Polish art/audio feedback, accessibility, and performance.
25. Run release checks, document controls, and deliver the playable source project.

## Project status checklist

- [x] Inventory existing files and preserve the empty starter paths.
- [x] Establish a no-dependency vanilla browser entry point and `npm run dev`.
- [x] Start a responsive, HiDPI-aware placeholder Canvas with a RAF loop.
- [x] Add cleanup-safe resize/page lifecycle handling and viewport fit tests.
- [x] Guard the animation loop against duplicate starts, cap tab-resume delta, and stop/reset it across visibility and page lifecycle changes.
- [x] Restrict debug controls to explicit localhost opt-in; add browser diagnostics for console warnings/errors, failed requests, and off-origin traffic.
- [x] Cache immutable Canvas tile geometry/neighbors and verify the loaded campaign remains playable offline.
- [x] Add deterministic Node.js unit coverage for simulation rules, boundary conditions, campaign progress, and restart behavior.
- [x] Add a responsive, state-driven HUD with level/resources/crop counts, wired controls, help, and optional sound effects.
- [x] Audit desktop, tablet, phone, and landscape layouts; keep controls reachable and add keyboard tile announcements plus explicit low-water/countdown text states.
- [x] Define documented state, level, tile, crop, irrigation, water, timer, score, and outcome data.
- [x] Centralize phase transitions and separate fixed-step simulation from rendering.
- [x] Freeze gameplay while paused; block actions after pause/outcomes and reset cleanly.
- [x] Model terrain, validate crop/channel placement, and block routes at obstacles.
- [x] Share grid/screen conversions and enable tile placement diagnostics.
- [x] Add data-driven crop profiles, seed-cost selection, placement preview, and keyboard planting.
- [x] Add finite water accounting for channel setup/upkeep, crop growth, and hazards; show costs and available/capacity water.
- [x] Add single-tile and shortest connected-route irrigation patterns, full path previews, and explicit no-refund channel removal.
- [x] Add crop lifecycle states, drought failure, mature harvesting, withered-crop clearing, and visible water-status feedback.
- [x] Add primary pointer/touch handling, board keyboard controls, documented shortcuts, and restart confirmation.
- [x] Define four distinct level configurations, gate level selection by wins, support replay, and persist best scores.
- [x] Implement the Level 1 tutorial with event-driven steps, a dismiss/replay overlay, no timer or water-loss hazard, and a first-attempt harvest objective.
- [x] Implement Level 2's telegraphed shifting gate, countdown, pause freeze, connection updates, and balanced win path.
- [x] Implement Level 3's required Turnip/Bean/Melon harvest and two viable ridge-crossing water routes.
- [x] Implement Level 4's mixed harvest, shifting gates, constrained water route, short countdown, and tested winning strategy.
- [x] Add a deterministic final-score breakdown, resource-exhaustion losses, persisted win records, and accessible results actions.
- [x] Complete campaign reset flow with confirmation, clean run/input resets, and local-storage failure fallback.
- [x] Polish original Canvas art, distinguish visual states beyond color, add render-only water/crop/harvest feedback, and complete muted, user-activated sound cues with reduced-motion support.
- [x] Define module responsibilities and a four-level brief mapping.
- [x] Record assumptions and the 25-phase sequence.
- [x] Document setup, controls, campaign objectives, architecture, persistence, accessibility, testing, and known limitations in the root README.
- [ ] Confirm the original Level 1 brief and compare the Level 2 request with its source brief when available.
- [ ] Reconcile the provisional four-level campaign mapping with the original Level 1/2 source documents.

## Assumptions

- Strategy G0089 is a single-screen, browser-based Canvas game with no
  framework or external runtime dependency.
- The original Level 1/2 source documents were not included in the repository.
  The supplied Level 1–4 requests define the implemented campaign and its
  current acceptance criteria.
- Level 2, Level 3, and Level 4 follow their supplied shifting-gate,
  mixed-harvest, and mastery-challenge requests respectively.
- First Furrow is intentionally tutorial-easy: one harvested Turnip or Bean
  satisfies its objective, but the tutorial requires selecting a crop and
  connecting that crop to player-placed irrigation before growth and harvest.
- Canvas art is drawn locally at runtime; no external or hotlinked assets are
  required. Its visual language remains open to further art-direction changes.
