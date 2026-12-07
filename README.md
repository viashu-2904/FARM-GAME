# Farm Tactician

Farm Tactician is a vanilla JavaScript Canvas strategy game. It requires Node.js
20+ and npm; no build step is needed.

The game uses only local JavaScript, CSS, Canvas-drawn art, browser audio, and
localStorage. It makes no third-party network requests or permission prompts.
Once served locally or loaded, the full campaign can be played without an
internet connection. Development diagnostics are available only on localhost
with `?debug=1`; they are hidden on production hosts.

## Run locally

```sh
npm install
npm run dev
```

Open `http://127.0.0.1:4173`.

## Automated tests

Run the deterministic, browser-free simulation and UI unit tests with:

```sh
npm test
```

Install the Playwright Chromium browser once, then run the real-control campaign
journey:

```sh
npx playwright install chromium
npm run test:e2e
```

The E2E suite starts the local server, clears campaign storage for a clean run,
and uses the actual crop/tool buttons, Canvas tile input, pause/restart dialogs,
and results controls. It completes all four levels, checks the Level 1 lesson,
Level 2 gate/countdown and pause behavior, the Level 3 mixed harvest, the Level
4 timed gate challenge, then reloads and verifies persisted unlocks and best
scores. Failures include Playwright's line-level assertion and a trace on failure.

## Manual campaign smoke test

1. Clear the site's `farm-tactician-campaign-progress-v1` localStorage entry,
   start First Furrow, select Turnip, plant on row 3/column 2 (one-based), choose
   Channel and Single tile, place the channel at row 2/column 2, wait until ripe,
   and harvest. The tutorial should advance only after each successful action
   and the results should unlock Better Rows.
2. In Better Rows, pause and verify the timer/gate countdown stop; resume, restart,
   then verify the gate shifts on its countdown. Harvest a Melon and Bean first,
   then a Turnip after the gate opens. Winning should unlock Water's Edge.
3. In Water's Edge, route around the ridge and harvest one Turnip, one Bean, and
   one Melon. A single-crop harvest should not satisfy the mixed objective.
4. In Final Harvest, route through the lower bend, plant one Turnip, two Beans,
   and one Melon, and harvest after the gate shift. Confirm campaign completion.
5. Reload and verify all levels remain unlocked with their best scores. Use the
   main-menu Reset progress action to restore a clean campaign when desired.
