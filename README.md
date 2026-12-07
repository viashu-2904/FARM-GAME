# Farm Tactician

Farm Tactician (Strategy G0089) is a single-screen farm strategy game built
with vanilla JavaScript, HTML, CSS, and the HTML Canvas 2D API. Plan irrigation,
grow a crop mix, and complete four progressively more demanding seasons.

All game code and art are local: the board is drawn on Canvas, and sound is
synthesized by the browser after the player enables it. There are no remote
assets, third-party runtime services, account requirements, or permission
prompts.

## Features

- Four playable campaign levels with distinct terrain, crop objectives, water
  budgets, and hazards.
- Turnip, Bean, and Melon crops with different seed costs, growth times, water
  use, drought tolerance, and harvest scores.
- Single-channel placement and shortest-path orthogonal irrigation routing.
- Deterministic crop growth, water accounting, geometry schedules, and timers.
- Tutorial, level selection, pause/resume, restart confirmation, results,
  campaign completion, and progress reset.
- Responsive Canvas board with keyboard and pointer/touch controls, a live HUD,
  contextual instructions, and reduced-motion support.
- Optional synthesized audio, muted by default.
- Local progress persistence with validation and a fresh-progress fallback for
  corrupt or unavailable browser storage.

## Campaign

| Level | Objective and constraints |
| --- | --- |
| **1 — First Furrow** | Untimed onboarding room. Harvest at least 8 points. Starts with 40 water and 8 seeds; no periodic water loss or shifting terrain. Turnip and Bean are available. A replayable, event-driven guide teaches the crop and irrigation loop. |
| **2 — Better Rows** | Harvest at least 61 points, including one crop from lower-bed plot `(4,3)` (one-based coordinates), within 45 seconds. Starts with 36 water and 10 seeds; the 1-water levy occurs every 18 seconds. All three crops are available. A gate shifts every 15 seconds with a 4-second warning; a fixed wall blocks the detour. The gate opening is required to reach the lower bed. |
| **3 — Water's Edge** | Harvest at least 52 points and the required mix of one Turnip, one Bean, and one Melon. Starts with 32 water and 6 seeds, with a 1-water levy every 20 seconds. There is no countdown; a ridge makes the shorter north route cheaper than the viable south bend. |
| **4 — Final Harvest** | Within 42 seconds, harvest at least 66 points and the mix of one Turnip, two Beans, and one Melon. Starts with 38 water and 9 seeds; the 1-water levy occurs every 12 seconds. Constrained routing and gates that shift every 15 seconds (5-second warning) combine the campaign mechanics. |

Level 2 and Level 4 shift schedules are deterministic and telegraphed. Pause
freezes simulation time and geometry. See [the implementation plan](docs/IMPLEMENTATION_PLAN.md)
and [playtest notes](docs/LEVEL_BALANCE.md) for mechanics and verified example
routes.

## Gameplay and scoring

1. Select an available crop and plant it on open soil or fertile soil.
2. Select **Channel**, then place one channel or route a shortest connected path
   from the water source. Crops need an orthogonally adjacent connected channel.
3. Keep enough water for channel upkeep and crop growth. Crops can grow using
   stored moisture for a limited time, then wither if drought continues.
4. Harvest a mature crop to clear its plot and earn its crop-specific yield.
   Withered crops can be cleared but earn no points.
5. Meet the visible harvest score, crop-mix, and (on Level 2) required-plot
   objective. A win unlocks the next level.

Crop profiles used throughout the campaign:

| Crop | Seed cost | Growth time | Water per full growth cycle | Drought tolerance | Harvest yield |
| --- | ---: | ---: | ---: | ---: | ---: |
| Turnip | 1 | 3 seconds | 0.5 | 0.5 seconds | 8 |
| Bean | 2 | 5 seconds | 1.5 | 2.5 seconds | 14 |
| Melon | 3 | 9 seconds | 4 | 6 seconds | 30 |

Final score is deterministic:

```text
harvest yield
+ 25 points for a win
+ floor(20 × water remaining ÷ water capacity)
+ whole seconds remaining on a timed win
```

Losses receive no win or time bonus; water-efficiency points still apply.
Objectives are based on harvested yield and any additional level requirements,
not the final-score bonuses. A timed season is lost at zero. A season can also
be lost when seeds are exhausted and no viable crop remains. Empty water alone
is not an immediate loss while seeds or a viable crop remain; a crop may still
grow from stored moisture. Results show the harvest summary, score factors, and
water used and remaining.

## Controls

- **Pointer or touch:** Click/tap a board tile to use the selected tool.
- **Keyboard:** Tab to the board, use arrow keys to select a tile, and press
  Enter to apply the selected action.
- **Tool shortcuts (board/page focused):** `1` Plant, `2` Channel, `3` Harvest,
  `4` Remove channel. Channel removal does not refund setup water.
- **Crop shortcuts (board/page focused):** `5` Turnip, `6` Bean, `7` Melon.
  Press the selected crop shortcut again to deselect it.
- **Pause/resume:** `Space` or `P` while the board/page is focused, or use the
  Pause button.
- **Restart:** `R` opens the restart confirmation while a season is active.
- **Help and dialogs:** Use the field-guide button; `Escape` closes dialogs or
  pauses a running season.
- **Menus and results:** Select an unlocked level before starting. Results offer
  retry/replay, next level, level selection, and main menu where applicable;
  campaign progress can be reset from the main menu after confirmation.
- **Development diagnostics:** On localhost only, open `/?debug=1`, then focus
  the board and press `D` or use the Debug button. The control is hidden on
  non-loopback hosts.

Buttons retain their standard keyboard behavior. Keyboard tile selection,
crop/tool states, important game events, timer urgency, and low water have
accessible labels or text feedback.

## Technology and architecture

- **Runtime:** ES modules in current evergreen browsers with Canvas 2D and
  `ResizeObserver`; no application framework or runtime package dependencies.
- **Simulation:** Pure-ish deterministic rules and a 50 ms fixed step, advanced
  by a bounded animation-frame loop. Hidden tabs pause the loop and reset its
  clock when visible again.
- **Rendering:** Canvas draws the board, crops, irrigation, warnings, and harvest
  feedback without mutating game state. Per-level tile geometry and neighbors
  are cached for repeated frames.
- **State and content:** Explicit game phases and transitions are centralized
  in `src/state/game-state.js`; campaign and crop definitions are data-driven.
- **Composition and input:** `game.js` connects the browser UI, simulation,
  rendering, persistence, sound, and tutorial. Pointer and keyboard input share
  the same action rules.
- **UI and accessibility:** Semantic HTML controls and status regions surround
  the Canvas. The UI supports narrow layouts, focus, live announcements, and
  the `prefers-reduced-motion` setting.
- **Persistence and sound:** Versioned localStorage saves are parsed and
  validated with fallback behavior; Web Audio is initialized only after the
  player's explicit sound action.

## Prerequisites

- Node.js 20 or newer and npm.
- For browser tests only: Playwright's Chromium browser. The browser download
  is separate from installing the npm package.

## Install and run

From the repository root:

```sh
npm install
npm run dev
```

Open <http://127.0.0.1:4173>. The development server serves local files and
binds to loopback by default. It sets a Content Security Policy and does not
make outbound requests for game resources.

Create a static production package without a bundler:

```sh
npm run build
```

The build is written to `dist/` and contains the HTML, CSS, `game.js`, and
`src/` modules. Host `dist/` with any static web server. The build does not
include tests, documentation, or development-server files.

Run the repository JavaScript syntax check:

```sh
npm run lint
```

## Tests

Run the browser-free deterministic unit suite:

```sh
npm test
```

Install Playwright's Chromium browser once if it is not installed already:

```sh
npx playwright install chromium
```

Run the end-to-end suite:

```sh
npm run test:e2e
```

The Playwright suite starts the local development server and uses actual
controls to complete all four levels, reload saved progress, test corrupt-save
fallback and development diagnostics, and play a campaign while the browser is
offline. It fails on browser console warnings/errors, failed requests, or
off-origin network requests. Traces are retained on test failure in
`.playwright-output/`.

The final release audit, exact command results, manual checklist, and
remaining gate status are recorded in
[docs/FINAL_QA_REPORT.md](docs/FINAL_QA_REPORT.md).

## Project structure

```text
.
├── docs/
│   ├── IMPLEMENTATION_PLAN.md
│   └── LEVEL_BALANCE.md
├── scripts/
│   ├── build.js        # Static production packaging
│   ├── dev-server.js   # Loopback development server
│   └── lint.js         # JavaScript syntax validation
├── src/
│   ├── audio/          # Optional synthesized sound
│   ├── input/          # Pointer/grid mapping and action creation
│   ├── levels/         # Campaign and crop data
│   ├── persistence/    # Validated campaign progress
│   ├── rendering/      # Canvas renderer and board layout
│   ├── runtime/        # Animation-loop and debug-mode helpers
│   ├── simulation/     # Rules, placement, geometry, and scoring
│   ├── state/          # Game state and phase transitions
│   ├── tutorial/       # Level 1 event-driven guide
│   └── ui/             # HUD and results display
├── tests/
│   ├── e2e/            # Playwright campaign journey
│   └── *.test.js       # Node.js built-in test runner
├── game.js             # Browser entry point and module composition
├── index.html          # Semantic game page and controls
├── style.css           # Responsive presentation
├── package.json        # Development scripts and test dependency
├── package-lock.json
└── playwright.config.js
```

## Accessibility, persistence, and privacy

The game supports keyboard-only play, visible focusable controls, semantic
labels, status announcements, non-color crop/water/hazard indicators, and
reduced-motion preferences. There are no flashing effects. Audio is off until
enabled by the player. Canvas is required for the board; the surrounding
instructions and controls remain semantic HTML.

Campaign progress uses the versioned key
`farm-tactician-campaign-progress-v1`. Saved values are validated before use.
Invalid or inaccessible storage starts a fresh in-memory campaign and reports
the issue in the interface; saving failures do not prevent play, but progress
may not survive a reload. Use **Reset progress** from the main menu to clear
unlocks and best scores after confirmation.

The app has no analytics, account system, remote game assets, or permission
requests. Loading it from a local server requires access to the files at first
load. Once loaded, gameplay has been verified while the browser is offline.
There is no service worker/PWA cache, so a fresh offline page load is not
guaranteed.

## Troubleshooting

- **`node` or `npm` is not recognized:** Install Node.js 20+ and reopen the
  terminal so its executable directory is on `PATH`.
- **Port 4173 is already in use:** Stop the other local server or set a
  different `PORT` environment variable before `npm run dev`.
- **Playwright cannot launch Chromium:** Run `npx playwright install chromium`
  and retry `npm run test:e2e`.
- **Progress appears to have reset:** Check whether browser storage is blocked,
  cleared, or invalid. The game reports storage errors in the instructions
  area and continues in memory.
- **The board does not respond:** Start or resume the level, then click/tap a
  tile or focus the Canvas and use the keyboard controls. Gameplay actions are
  disabled while paused and after a result.
- **Sound is unavailable or silent:** Sound is optional and requires browser
  Web Audio support; use the Sound button after the page loads.

## Development notes and limitations

- `npm run dev`, `npm test`, and `npm run test:e2e` are the available package
  scripts.
- Simulation rules should remain deterministic and browser-independent where
  practical; rendering should remain read-only.
- Add or update focused tests when changing campaign rules, objectives, state
  transitions, persistence, or browser interactions.
- The repository has no `LICENSE` file. No external image/audio assets are
  bundled, so no third-party asset attribution is currently required. Obtain
  the project owner's permission before reusing or redistributing the project.
