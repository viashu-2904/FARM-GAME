# Farm Tactician — Level Balance and Playtest Notes

## Verification method

The winning plans below were checked against the shipped campaign registry with
50 ms deterministic simulation steps in `npm test`; Level 2's lower-bed
requirement and exact route/water ledger have focused simulation assertions.
The browser journey in `npm run test:e2e` also played the real campaign controls,
Canvas placements, growth, harvests, geometry shifts, results, and persisted
unlocks. It additionally checks corrupt-save fallback, local-only debug
controls, offline play after initial load, browser console diagnostics, and
network requests. Coordinates in the walkthroughs are one-based
`(row, column)`; tile IDs and the campaign registry are zero-based. Water
ledgers assume actions happen promptly and the stated growth/wait time is exact.

The shared scoring rule is harvested yield + 25 for a win + up to 20 points for
remaining water + whole seconds remaining on a timed win. The objective uses
harvest yield, not the final bonus score.

## Level 1 — First Furrow (onboarding)

- **Objective:** Harvest at least 8 crop points; no timer.
- **Starting resources:** 40/40 water and 8 seeds; no periodic water loss.
- **Crop choices:** Turnip (1 seed, 3 seconds, 0.5 water/cycle, 8 points) or
  Bean (2 seeds, 5 seconds, 1.5 water/cycle, 14 points).
- **Constraints:** The player must plant a crop and make a real orthogonal
  irrigation connection. The boulder and dry tile block placement; the guide
  progresses on successful crop selection, planting, channel-pattern selection,
  connection, maturity, and harvest events.
- **Verified solution:** Select Turnip; plant at `(3,2)`. Place one Single-tile
  channel at `(2,2)`, beside the source at `(2,1)` and the crop. Wait 3 seconds
  and harvest. Water ledger: `40 - 2 setup - 0.3 channel upkeep - 0.5 crop =
  37.2`. The harvest wins; final score is 51 (8 yield + 25 objective + 18 water
  efficiency). Automated simulation and the real-control browser journey pass.
- **Balance check:** Deliberately forgiving: either available crop can win and
  the turnip path is the quick tutorial route. There is no forced waiting for
  geometry, countdown, or water refill. The short growth wait teaches the loop
  without adding deadline pressure.

## Level 2 — Better Rows (timing and geometry)

- **Objective:** Harvest at least 61 points and harvest at least one crop from
  lower-bed plot `(4,3)` after the gate opens; 45-second countdown. The plot
  requirement is independent of score and displayed as live HUD progress.
- **Starting resources:** 36/36 water and 10 seeds; first 1-water levy at 18
  seconds.
- **Crop choices:** Turnip (1 seed, 3 seconds, 0.5 water/cycle, 8 points), Bean
  (2 seeds, 5 seconds, 1.5 water/cycle, 14 points), and Melon (3 seeds,
  9 seconds, 4 water/cycle, 30 points).
- **Constraints:** The gate alternates every 15 seconds between `(3,3)` and
  `(3,4)`, telegraphed 4 seconds before the shift. The shift blocks one empty
  tile, recomputes channel connectivity, and leaves crops safe. Pause freezes
  both schedules. A fixed wall at `(4,2)` blocks the lower-left detour; the
  lower bed is unreachable from the source-side channels until the gate opens.
- **Verified solution:** Place one Single-tile channel at `(2,2)`. Plant Melons
  at `(2,3)` and `(3,2)`; both touch the channel. Grow for 9 seconds and harvest
  both (60 points). Wait for the 15-second gate shift, then use a route to the
  now-open gate at `(3,3)`. The route installs two channels through the cleared
  crop plot; plant a Turnip in the lower bed at `(4,3)`. Grow for 3 seconds and
  harvest before the next shift. Total elapsed time is 18 seconds, leaving 27
  seconds. Water ledger: `36 - 6 setup - 2.88 channel upkeep - 1 hazard levy -
  8.5 crop demand = 17.62`. The run wins with 68 harvest points and a final
  score of 129.
- **Balance decision:** The earlier 75-second clock left 57 seconds on this
  verified 18-second solution, while the old 45-point target let two Melons
  win before the first gate movement. Two Melons alone now score 60; replanting
  and harvesting a near-source Turnip can exceed 61 before the shift, so the
  objective also requires a harvest from `(4,3)`. The fixed wall and gate make
  the lower plot reachable only through the changing passage. A deterministic
  test confirms that exceeding the score without the lower-bed harvest does
  not end the level. The 45-second clock leaves 27 seconds on the verified
  route; the player also has time to use the next 30-second gate phase after
  missing the first opening.

## Level 3 — Water's Edge (crop and route planning)

- **Objective:** Harvest at least 52 points and the required mix: one Turnip,
  one Bean, and one Melon. No countdown.
- **Starting resources:** 32/32 water and 6 seeds; the required mix uses all six
  seeds. A 1-water levy occurs every 20 seconds.
- **Crop choices:** Turnip (1 seed, 3 seconds, 0.5 water/cycle, 8 points), Bean
  (2 seeds, 5 seconds, 1.5 water/cycle, 14 points), and Melon (3 seeds,
  9 seconds, 4 water/cycle, 30 points). The required mix itself yields exactly
  52.
- **Constraints:** A stone ridge splits the beds. The source-side starter
  channel only waters one plantable plot; routes must bridge to one of two
  separated planting zones. Route setup and connected-channel upkeep consume
  water, while the level has no countdown.
- **Verified north solution:** Route to `(3,3)`, placing five new channels via
  `(2,6)`, `(2,5)`, `(2,4)`, `(2,3)`, `(3,3)`. Plant Turnip at `(2,2)`, Bean at
  `(3,2)`, and Melon at `(4,3)`. Grow for 9 seconds and harvest the mix. Ledger:
  `32 - 12.5 route setup - 6.48 upkeep for six connected channels - 6 crop
  demand = 7.02 water remaining`. There is no levy before harvest; the run wins
  with final score 81.
- **Verified south-bend solution:** Route to `(5,3)` around the ridge. The
  deterministic shortest route uses six new channels. Plant Turnip at `(4,3)`,
  Bean at `(4,5)`, and Melon at `(5,2)`. Grow 9 seconds and harvest. Ledger:
  `32 - 15 route setup - 7.56 upkeep for seven connected channels - 6 crop
  demand = 3.44 water remaining`; this also wins with the required mix.
- **Balance check:** The north route is the water-efficient choice and gives
  two more water-efficiency score points than the verified south route. The
  south route remains feasible and opens the distinct southern beds. The north
  route is advantageous, but is not the only winning route. This is a
  deliberate safe-versus-cheaper routing choice, not an equal-cost fork. The
  mixed objective prevents a Turnip-only strategy; the un-timed 9-second crop
  cycle lets the player focus on route planning.

## Level 4 — Final Harvest (combined mastery)

- **Objective:** Within 42 seconds, harvest at least 66 points and the mix of
  one Turnip, two Beans, and one Melon.
- **Starting resources:** 38/38 water and 9 seeds; a 1-water levy occurs at 12
  seconds. Required crop seeds total 8.
- **Crop choices:** Turnip (1 seed, 3 seconds, 0.5 water/cycle, 8 points), Bean
  (2 seeds, 5 seconds, 1.5 water/cycle, 14 points), and Melon (3 seeds,
  9 seconds, 4 water/cycle, 30 points); the mixed objective requires all types.
- **Constraints:** The initial rock wall blocks the direct path. The upper and
  east gates alternate every 15 seconds with a 5-second warning. The tested
  lower-bend route stays connected through the shift. Channel setup, upkeep,
  crop demands, hazard levy, and the short clock all compete for resources.
- **Verified solution:** Route to `(5,3)` using five new channels for 15 water.
  Allow 4 seconds for setup, then plant Turnip at `(4,2)`, Bean at `(5,4)`,
  Melon at `(6,1)`, and the second Bean at `(6,2)`. Grow for 9 seconds, wait
  2 seconds for the first gate shift, then harvest all four. All crops are ripe
  before the shift; the route remains connected afterwards. At 15 seconds, the
  water ledger is `38 - 15 setup - 3.6 setup-period upkeep - 8.1 growth-period
  upkeep - 7.5 crop demand - 1 levy - 1.8 wait-period upkeep = 1`. The win has
  27 seconds remaining and a final score of 118.
- **Balance check:** This strategy is covered both by the exact-water simulation
  test and by the browser-level campaign journey. The 42-second clock leaves
  27 seconds after the verified plan, but the constrained route, four plant
  actions, mixed harvest, and shrinking 1-water margin make this materially
  harder than Level 3.

## Cross-level exploit, feedback, and softlock checks

- **Repeated spending:** An occupied channel cannot be placed/charged again;
  preview/placement charges only newly placed route cells. Channel removal is
  explicit and gives no setup-water refund. Covered by the water/placement
  unit tests.
- **Repeated harvest:** A successful harvest clears the crop. Harvesting that
  tile again cannot award score a second time; withered crops clear for zero
  yield. Covered by crop lifecycle and simulation tests.
- **Geometry safety:** The shifting cells are validated as ordinary plantable
  terrain in level data. Shifts preserve crops and recompute channel flow;
  the Level 2 and Level 4 verified routes remain winnable. Pause freezes the
  clock and shift schedule.
- **Failure feedback:** Objectives and mixed-crop counts are shown in the HUD;
  irrigation preview shows the route and water cost; disconnected/blocked
  channels and crop water/drought state have contextual feedback; countdown
  and gate warnings are visible. The final-result panel explains timeout and
  resource/seed exhaustion.
- **Softlocks:** Each level has a tested winning path. Empty water alone does
  not end a run while viable crops or seeds remain; losses occur when the clock
  expires or resources/seeds leave no viable crop path. Retry/restart rebuild
  level state from its configuration.

## Regression commands

```sh
npm test
npx playwright install chromium
npm run test:e2e
```

The balance-sensitive assertions live in `tests/simulation.test.js`,
`tests/campaign.test.js`, and `tests/e2e/campaign.spec.js`.

## Final QA status

The balance configurations and exact winning ledgers remained unchanged in the
release audit. Node unit tests verify the Level 2 and Level 4 winning routes,
and the campaign journey historically completed all four levels through the UI.
The final Playwright rerun at 1280×900 did not pass: Level 1 failed with a
Turnip reaching a withered state after the tutorial channel step, before the
journey reached Levels 2–4. Direct browser reproduction of the Level 1 tutorial
route passed. See [FINAL_QA_REPORT.md](FINAL_QA_REPORT.md) for command evidence
and release-gate status.
