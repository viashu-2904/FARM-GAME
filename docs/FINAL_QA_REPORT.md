# Farm Tactician — Final QA Report

## Audit status

**Release gate: BLOCKED.**

The unit suite, JavaScript syntax lint, and static production build pass.
One of two final Playwright tests fails in the real Level 1 tutorial step:
the Turnip becomes withered instead of ripe, so the campaign journey cannot
reach Levels 2–4 in that rerun. A direct browser reproduction of the same
Level 1 route passed. The campaign configuration and deterministic route tests
confirm that Levels 2–4 exist and have verified winning states, but the final
Playwright rerun is not green.

## Environment

- Operating system: Microsoft Windows
- Node.js: 26.14.0
- npm: 11.21.3
- Playwright package: `@playwright/test` 1.65.2
- Playwright viewport: 1280×900
- Application URL: `http://127.0.0.1:4173`
- Development server: `scripts/dev-server.js`

Node.js 20+ is required by the README. Node.js 26.14.0 was installed and used
for this audit.

## Exact commands

| Command | Result | Evidence |
| --- | --- | --- |
| `npm test` | PASS | 71 tests passed, 0 failed |
| `npm run lint` | PASS | JavaScript syntax check passed for 37 files |
| `npm run build` | PASS | Static package created in `dist/` |
| `npm run test:e2e` | FAIL at final rerun | 1 passed, 1 failed; Level 1 tutorial crop became withered instead of ripe |

The unit suite was rerun after the release tooling changes and passed 71/71.
Lint and build were run after the scripts were added. The final E2E suite was
rerun after the original campaign journey was restored.

A previous final-shape E2E run before the final reruns reported:

```text
2 passed
```

That run is retained as evidence that the journey passed once, but it does not
make the final rerun passing. The final rerun is the release result.

## Manual test checklist

| Area | Result | Notes |
| --- | --- | --- |
| App startup and title | PASS | Direct browser load showed Farm Tactician and First Furrow |
| Level 1 start | PASS | Start level and tutorial begin |
| Level 1 crop selection | PASS | Turnip selected |
| Level 1 planting | PASS | Direct browser keyboard/pointer route planted one Turnip |
| Level 1 irrigation | PASS | Direct channel at `(1,1)` connected and crop ripened |
| Level 1 harvesting | PASS | Direct browser route reached a ripe crop and tutorial harvest state |
| Level 1 direct browser tutorial | PASS | Ripened and harvested in the integrated browser at a 1280×900-size viewport |
| Level 1 Playwright tutorial | FAIL | Playwright reported `1 planted · 0 ripe`; crop withered from drought |
| Level 2 UI and geometry | BLOCKED by final campaign rerun | No UI completion evidence in the final rerun beyond the unit and earlier passing journey |
| Level 3 UI and mixed crop objective | BLOCKED by final campaign rerun | No UI completion evidence in the final rerun; deterministic unit routes pass |
| Level 4 UI and combined challenge | BLOCKED by final campaign rerun | No UI completion evidence in the final rerun; deterministic unit route passes |
| Pause/resume | PASS in earlier Playwright run | Final rerun stopped before pause |
| Restart | PASS in earlier Playwright run | Final rerun stopped before restart |
| Persistence/reload | PASS in corrupt-save test | Level unlock persistence passed in the earlier four-level journey |
| Corrupt-save fallback | PASS | Final Playwright test passed |
| Development debug opt-in | PASS | Final Playwright test passed |
| Responsive viewport unit fit | PASS | Wide, narrow, and letterboxed fitting unit tests pass |
| Console/network diagnostics | PASS where reached | No console/network defect was reported by the passing debug test |

No manual four-level UI completion can be marked passing for the final build
because the final campaign rerun stopped in Level 1.

## Automated coverage

The unit suite covers:

- Water spending, refunds, zero-water, channel upkeep, and crop demand
- Crop growth, drought, maturity, and harvest eligibility
- Tile placement and collision
- Irrigation connectivity and route planning
- Geometry shifts and timer boundaries
- Win/lose conditions and simultaneous terminal resolution
- Score calculation
- Level unlocking and restart reset
- Campaign persistence fallback
- Fixed-step animation and clean loop behavior

The browser suite targets:

- Tutorial completion
- Crop selection and planting
- Irrigation placement
- Growth and harvesting
- All four level controls and transitions
- Level 2 gate countdown
- Level 3 mixed crop objective
- Level 4 combined objective
- Pause/restart/results
- Persistence after reload
- Corrupt-save fallback
- Development debug mode
- Console, failed-request, and off-origin diagnostics

## Manual and automated findings

### Final Playwright Level 1 failure

At the final rerun, the test reported:

```text
Expected: "1 planted · 1 ripe"
Received: "1 planted · 0 ripe"
Instruction: "Turnip withered from drought."
Announcement: "Selected row 3, column 2: soil, Turnip, withered, failed from drought."
```

The final rerun stopped at this assertion and did not exercise later UI levels.
The direct browser route at the same Level 1 crop/channel location ripened in
3.5 seconds and reached "Harvest your crop."

No gameplay code change was made to mask or weaken this failure.

## Balance and level completeness

- Level 1: complete tutorial implementation and verified unit win
- Level 2: complete shifting-gate implementation and verified route
- Level 3: complete mixed-crop/routing implementation and two verified routes
- Level 4: complete timed, mixed-crop, shifting-gate implementation and one
  verified route

No level is a placeholder. The exact resources, objectives, route notes, and
known exploit checks are in
[LEVEL_BALANCE.md](LEVEL_BALANCE.md).

## Known issues

1. The final Playwright campaign journey is not stable/reliable in this
   environment: its first Level 1 Turnip can be reported as withered instead of
   ripe. This is the release-blocking issue.
2. This audit could not mark a final UI manual playthrough of Levels 2–4.
3. The repository has no PWA/service-worker cache; a fresh offline load is not
   guaranteed. Gameplay was designed to continue offline after initial load,
   with network behavior covered by E2E diagnostics.

## Documentation and tooling updates

- Added `npm run lint` for JavaScript syntax validation.
- Added `npm run build` for a static `dist/` package.
- Added `dist/` to `.gitignore`.
- Updated README setup/build/test instructions.
- Updated the implementation plan for the static build and lint scripts.
- Updated balance notes with final QA status.

## Final acceptance

| Acceptance gate | Status |
| --- | --- |
| Project structure complete | PASS |
| Single-screen responsive 2D Canvas | PASS |
| Crop selection and placement | PASS |
| Irrigation, water economy, HUD, and timers | PASS |
| Restart, pause, win, and lose logic | PASS (unit and earlier browser evidence) |
| All four level configurations complete | PASS |
| Level 1 tutorial UI | BLOCKED at final Playwright rerun |
| Level 2 UI geometry/countdown | BLOCKED from final rerun |
| Level 3 UI mixed objective | BLOCKED from final rerun |
| Level 4 UI combined challenge | BLOCKED from final rerun |
| Unit tests | PASS |
| JavaScript lint | PASS |
| Static production build | PASS |
| Final full Playwright journey | FAIL |
| README setup reproducible | PASS |

**Final decision:** not release-ready until the final Level 1 Playwright
campaign rerun passes and the E2E journey completes Levels 2–4 on the final
build.
