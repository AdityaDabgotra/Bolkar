# Bolkar progress

**31 December 2026 · Approved · B00 and B01 complete · B02 in progress**

Read the [approved plan](Bolkar-Plan.md) and [bootstrap design](docs/design/B00-bootstrap.md) before resuming. The user approved the full plan. Do not ask again between features.

| Milestone | Evidence |
| --- | --- |
| Initial setup | Empty public repository verified. MIT license committed as e6012e4. |
| Active branch | B02 on feature/panel based on 6c850a9. B03 through B26 pending. |
| Local workspace | Git initialized. Local shell and browser failed during Windows sandbox startup. Local files may predate this log. Preserve them when reconciling history. |
| Recovery | The repeated startup failure triggered a stop. The user authorized an alternate route. Work continues through GitHub. |
| Verification | The mock ran in an isolated JS harness with ordered output, eight rejected inputs and three interruption positions. The [Windows checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52958883488) passed npm ci, format, lint, strict types, 3 unit tests, 1 integration test, build, AST checks, Gitleaks and demo. The [upgrade run](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52959011564) produced a clean npm audit. See the [manual review](docs/security/B00.md). |
| Release | No installer, local model or cloud run yet. |

## B00 complete

[PR #1](https://github.com/AdityaDabgotra/Bolkar/pull/1) merged at 22c047a. The [head checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52959144289), [PR CI](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52959192900) and [post-merge Windows build](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52959395608) all passed. The [cleanup job](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52959396465) deleted the merged remote branch. No local feature branch existed.

Commands included npm ci --ignore-scripts, npm run verify, npm run demo and gitleaks git --redact --no-banner . on Windows. Fixed a TypeScript test failure by using for-await. Updated esbuild to 0.28.2. Final npm audit and Gitleaks reported no findings. GUI and installer checks remain pending.

## B01 complete

See the [model contract design](docs/design/B01-model-contract.md). The typed interface, bounded collector and scripted provider are covered by additional tests.

The [formatted preview](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52959881072) passed 9 unit and 3 integration tests, strict type checks, production build, static analysis and npm audit. The committed source initially failed formatting in model.ts. Applied Biome's line wraps. See [B01 review](docs/security/B01.md). The same formatting issue affected two builds before correction.

[PR #2](https://github.com/AdityaDabgotra/Bolkar/pull/2) merged at 6c850a9. The [head](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52960042720), [PR](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52960094411), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52960309885) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52960310516) jobs passed. Windows ran npm ci --ignore-scripts, npm run verify, npm run demo and Gitleaks. 12 tests passed. No findings from npm audit or Gitleaks. Remote branch deletion confirmed. No local feature branch existed.

## B02 in progress

See the [desktop panel design](docs/design/B02-panel.md). Verify the simulation and Electron smoke checks on Windows before merge.
