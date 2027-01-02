# Bolkar progress

**2 January 2027 · Approved · B00–B18 complete · B19 in progress**

Read the [approved plan](Bolkar-Plan.md) and [bootstrap design](docs/design/B00-bootstrap.md) before resuming. The user approved the full plan. Do not ask again between features.

| Milestone | Evidence |
| --- | --- |
| Initial setup | Empty public repository verified. MIT license committed as e6012e4. |
| Active branch | B19 on feature/pointer-switch based on 992ad19. |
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

## B02 complete

See the [desktop panel design](docs/design/B02-panel.md). Verify the simulation and Electron smoke checks on Windows before merge.

[PR #3](https://github.com/AdityaDabgotra/Bolkar/pull/3) merged at 7b0db81. [Feature](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52960976373), [PR](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52961150543), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52961406723) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52961407050) passed on GitHub. Verified remote deletion. No local feature branch existed. Windows ran npm ci --ignore-scripts, npm run verify, npm run demo, npm run test:desktop and Gitleaks. 15 tests and the Electron smoke test passed. No npm audit or Gitleaks findings. Fixed initial panel formatting and one CSS specificity warning. [Panel review](docs/security/B02.md).

## B03 complete

See the [design note](docs/design/B03-task-loop.md). Complete and verify this feature on Windows before merge.

[Preview run](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52961828291) passed 18 unit and 4 integration tests, Electron smoke, type checks, lint, build, static checks and npm audit. Reviewed and applied Biome formatting to three new files. See the [loop security review](docs/security/B03.md). Require the full checks on the final revision before merging.

[PR #4](https://github.com/AdityaDabgotra/Bolkar/pull/4) merged at c5993dd. [Feature](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52961995742), [PR](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52962048687), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52962236326) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52962236573) passed on GitHub. Verified remote deletion. No local feature branch existed. Windows ran npm ci --ignore-scripts, npm run verify, npm run demo, npm run test:desktop and Gitleaks. 22 tests and the Electron smoke test passed. No npm audit or Gitleaks findings. Applied formatting corrections to loop and test files. [Security review](docs/security/B03.md).

## B04 complete

See the [design note](docs/design/B04-interrupt.md). Complete and verify this feature on Windows before merge.

[Windows preview](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52962662038) passed 26 tests and Electron smoke, formatting, lint, strict types, production build, static checks and npm audit. Applied the reviewed formatting preview. See the [security review](docs/security/B04.md). Verify final head and main before continuing.

[PR #5](https://github.com/AdityaDabgotra/Bolkar/pull/5) merged at 7bf7ffb. [Feature](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52962852887), [PR](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52962909904), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52963155146) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52963155488) passed on GitHub. Verified remote deletion. No local feature branch existed. Windows ran npm ci --ignore-scripts, npm run verify, npm run demo, npm run test:desktop and Gitleaks. 26 tests and the Electron smoke test passed. No npm audit or Gitleaks findings. Corrected session formatting. [Interruption review](docs/security/B04.md).

## B05 complete

See the [design note](docs/design/B05-emergency-stop.md). Complete and verify this feature on Windows before merge.

[Windows preview](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52963855304) passed 27 tests and Electron smoke, formatting, lint, strict types, production build, static checks and npm audit. Applied the reviewed formatting preview. See the [security review](docs/security/B05.md). Verify final head and main before continuing.

[PR #6](https://github.com/AdityaDabgotra/Bolkar/pull/6) merged at 4630439. [Feature](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52964168847), [PR](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52964207387), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52964528352) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52964528381) passed on GitHub. Verified remote deletion. No local feature branch existed. Windows ran npm ci --ignore-scripts, npm run verify, npm run demo, npm run test:desktop and Gitleaks. 27 tests and the Electron smoke test passed. No npm audit or Gitleaks findings. Fixed .NET whitespace and startup formatting. Native stop harness passed. [B05 measurements](docs/security/B05.md).

## B06 complete

See the [design note](docs/design/B06-safe-uia.md). Complete and verify this feature on Windows before merge.

The first Windows fixture failed to resolve its button in both [preview](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52965189113) and [full CI](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52965189131) on a82c54a. Synthetic policy cases passed. The reader returned no targets. Batching the approved metadata properties and adding fixture-only diagnostics. Keep the same assertions and safety limits. Stop for assistance if the same failure occurs a third time.

The [batched preview](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52965521663) passed the same real window button, reference stability and password checks without any relaxation. The UIA and stop fixtures, Electron smoke, 27 Node tests, .NET formatting and package review, strict types, lint, build, static checks and npm audit passed. [B06 manual review](docs/security/B06.md). Verify the PR head and main before advancing.

[PR #7](https://github.com/AdityaDabgotra/Bolkar/pull/7) merged at 0489128. [Feature](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52965801242), [PR](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52965840185), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52966194866) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52966194523) passed on GitHub. Verified remote deletion. No local feature branch existed. Windows ran npm ci --ignore-scripts, npm run verify, npm run demo, npm run test:desktop and Gitleaks. 27 tests and the Electron smoke test passed. No npm audit or Gitleaks findings. Fixed the real UIA fixture by batching metadata requests. [B06 review](docs/security/B06.md).

## B07 complete

See the [design note](docs/design/B07-capture-scope.md). Complete and verify this feature on Windows before merge.

### Previous stopping point

The [feature branch](https://github.com/AdityaDabgotra/Bolkar/tree/feature/capture-scope) is based on 0489128. Batches of synthetic policy checks passed on 3ab8539, including the indicator, obstruction, sensitive-field, cancellation and buffer-cleanup cases. [Preview](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52966877494) and [Windows checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/52966877586) failed the same real fixture button assertion previously observed twice during B06. At least one target was returned. The empty observation diagnostic did not run. The real image capture test and later gates have not run on this branch. No B07 merge. User asked before further diagnosis. Preserve the safety policy and existing assertions.

### 1 January 2027 — resumed

The user requested continued diagnosis and review of Freefall. The Windows fixture previously ran an asynchronous scenario from every ContentRendered event. Replacing content could start a second button test after the original button was removed. Bind the start handler only until the first render, log numeric fixture roles and require the button and final password control to be visible. Retain all original assertions and guardrails.

[Windows preview](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53165184381) on 377aca4 passed the unchanged button assertion, region color, password rejection, 27 Node tests, desktop smoke and native checks. One-shot fixture startup resolved the repeated failure. Added a two-second freshness deadline, null-window guard and moved-target tests. See [capture review](docs/security/B07.md). Verify the final branch and main before proceeding.

[PR #8](https://github.com/AdityaDabgotra/Bolkar/pull/8) merged at f63eae7. [Head](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53165444700), [PR checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53165449944), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53165866277) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53165866404) passed. Remote branch deletion confirmed. No local feature branch. Windows verification includes native tests, package audits, Gitleaks, npm ci --ignore-scripts, npm run verify, npm run demo and npm run test:desktop.

## B08 complete

[Design note](docs/design/B08-local-ocr.md). Complete the recorded acceptance tests and security review before merge.

[Windows preview](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53166680493) passed the native OCR engine and text-only provider integration, 29 Node tests, desktop smoke, builds, strict checking and dependency audits. Reviewed Biome's union formatting correction for observation.ts. [B08 review](docs/security/B08.md) records memory lifetime and model packaging considerations. The app remains in demonstration mode pending live integration.

[PR #9](https://github.com/AdityaDabgotra/Bolkar/pull/9) merged at 11a6967. [Head](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53166987035), [PR checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53167027864), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53167347514) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53167347918) passed. Remote branch deletion confirmed. No local feature branch. Windows verification includes native tests, package audits, Gitleaks, npm ci --ignore-scripts, npm run verify, npm run demo and npm run test:desktop.

## B09 complete

[Design note](docs/design/B09-guide-overlay.md). Complete the recorded acceptance tests and security review before merge.

[Windows feature run](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53168135068) passed the GUIDE fixture, native checks, 29 Node tests, Electron panel smoke, build, lint, formatting, type checking, Gitleaks and package audits. The [manual review](docs/security/B09.md) distinguishes the live CI desktop from the simulated scale matrix.

[PR #10](https://github.com/AdityaDabgotra/Bolkar/pull/10) merged at cf19a11. [Head](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53168488324), [PR checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53168497097), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53168855199) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53168855206) passed. Remote branch deletion confirmed. No local feature branch. Windows verification includes native tests, package audits, Gitleaks, npm ci --ignore-scripts, npm run verify, npm run demo and npm run test:desktop.

## B10 complete

[Design note](docs/design/B10-provider-settings.md). Complete the recorded acceptance tests and security review before merge.

[Windows run a1c39da](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53170023268) passed 24 unit, eight integration and one frozen-panel test plus the desktop smoke, native checks, npm and NuGet audits, full-history Gitleaks and static checks. Formatting findings from two pre-PR revisions were corrected. The [manual review](docs/security/B10.md) covers the native vault, service IP exclusions, key lifetime and socket monitoring. No real key or live provider was used. Biome reports a configuration deprecation for recommended rules. Preserve equivalent coverage when migrating.

One [preview run](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53170389529) failed with a generic desktop startup error after the native, build and Node checks passed. The stage was unknown. Separate the vault and stop publish paths, probe the published vault on every build and report only fixed startup stage names. Keep the 5 s helper startup timeout, 750 ms stop lease and full desktop suite unchanged.

[PR #11](https://github.com/AdityaDabgotra/Bolkar/pull/11) merged at a2c32dd. [Head](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53170729265), [PR checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53170733388), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53171136507) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53171136048) passed. Remote branch deletion confirmed. No local feature branch. Windows verification includes native tests, package audits, Gitleaks, npm ci --ignore-scripts, npm run verify, npm run demo and npm run test:desktop.

## B11 complete

[Design note](docs/design/B11-chat-completions.md). Complete the recorded acceptance tests and security review before merge.

[Windows preview](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53171777429) ran 24 unit, 12 integration and one freeze test successfully on a formatted checkout. The branch's initial formatting check flagged chat.integration.ts. Applied the formatter output and updated the stream builder to a template literal. [Security review](docs/security/B11.md) records strict wire compatibility and limits. Protocol fixtures use no live API.

[PR #12](https://github.com/AdityaDabgotra/Bolkar/pull/12) merged at 89fce8c. [Head](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53172127778), [PR checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53172136581), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53172527604) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53172527693) passed. Remote branch deletion confirmed. No local feature branch. Windows verification includes native tests, package audits, Gitleaks, npm ci --ignore-scripts, npm run verify, npm run demo and npm run test:desktop.

## B12 complete

[Design note](docs/design/B12-local-profiles.md). Complete the recorded acceptance tests and security review before merge.

[Windows checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53173091321) passed 26 unit, 15 integration and one freeze test plus Electron smoke, native checks, build, formatting, lint, type check, static checks, Gitleaks and npm and NuGet audits. Three independent loopback fixtures exercised the CLI, keyless readiness, JSON, tool and interruption paths. [Manual review](docs/security/B12.md) records server trust and protocol limits.

The [preview desktop run](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53173495884) failed at local document loading. Both Windows checks for that revision passed. This is the second intermittent panel startup issue across B10 and B12. The earlier one lacked stage information. Switch from file navigation to a session-only asset map and assert the exact document and resources. Do not relax the smoke or watchdog requirements.

The first custom-scheme test reached the document but the Resource Timing entries did not include the script. Verify the same URL assertions from the document script and stylesheet collections. Also require applied CSS and a mounted React input. Keep the original launch and isolation checks.

The third intermittent launch failure occurred in [Windows checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53174198225) at 6d5f174 during navigation with code -2. The user authorized resuming on 2 January. The local sandbox still fails at setup. Continue through GitHub Windows CI. Add a deterministic cold-start case alongside the existing real freeze test. No timeout changes or retries.

At 68aa63b the intentional cold-construction delay produced an emergency stop immediately followed by -2 on each runner. Existing smoke and freeze tests passed before this new regression test failed. Move hidden window construction before the heartbeat and require stop registration before navigation, showing the panel or registering its shortcut. The security review links the three jobs for this experiment.

[PR #13](https://github.com/AdityaDabgotra/Bolkar/pull/13) merged at 85114f5. [Head](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53275664353), [PR checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53275668213), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53276021260) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53276011407) passed. Remote branch deletion confirmed. No local feature branch. Windows verification includes native tests, package audits, Gitleaks, npm ci --ignore-scripts, npm run verify, npm run demo and npm run test:desktop.

## B13 complete

[Design note](docs/design/B13-ollama.md). Complete the recorded acceptance tests and security review before merge.

[Windows feature checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53276582306) passed all 45 Node tests, the desktop smoke and cold-start regression, native gates, build, formatting, strict types, lint and audits. Ollama integration tests cover a synthetic image, usage, JSON, tools and failure paths in the task loop. Added an explicit abort-before-key-read assertion for the final runs. [Security review](docs/security/B13.md) records loopback trust and compatibility constraints.

[PR #14](https://github.com/AdityaDabgotra/Bolkar/pull/14) merged at 3347a82. [Head](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53276925294), [PR checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53276937269), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53277242715) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53277243018) passed. Remote branch deletion confirmed. No local feature branch. Windows verification includes native tests, package audits, Gitleaks, npm ci --ignore-scripts, npm run verify, npm run demo and npm run test:desktop.

## B14 complete

[Design note](docs/design/B14-anthropic.md). Complete the recorded acceptance tests and security review before merge.

[Windows checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53277666244) passed 27 unit, 20 integration and one freeze test, Electron smoke, cold launch, native checks, formatting, lint, types, build and security scans. The Messages fixture inspected a synthetic header and base64 input, fragmented tool JSON, token counters, interrupted sockets and sanitized errors. [Manual review](docs/security/B14.md) records limitations. No cloud request or live key was used.

[PR #15](https://github.com/AdityaDabgotra/Bolkar/pull/15) merged at eb1dd17. [Head](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53278002222), [PR checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53278011345), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53278308319) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53278308324) passed. Remote branch deletion confirmed. No local feature branch. Windows verification includes native tests, package audits, Gitleaks, npm ci --ignore-scripts, npm run verify, npm run demo and npm run test:desktop.

## B15 complete

[Design note](docs/design/B15-gemini.md). Complete the recorded acceptance tests and security review before merge.

[Windows implementation run](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53278930591) passed 27 unit, 30 integration and one freeze test, the desktop smoke and cold-launch regression, native fixtures, formatting, type checks, lint, build, static checks, Gitleaks and package audits. The seven-profile matrix exercised both image/tool and OCR/JSON paths, unchanged endpoint binding and credential denial on unsupported capabilities. [Manual review](docs/security/B15.md) records remaining live tests. The user's local Windows environment is unavailable. Verification continues through GitHub Actions.

[PR #16](https://github.com/AdityaDabgotra/Bolkar/pull/16) merged at b8bbfe4. [Head](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53279198639), [PR checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53279208430), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53279538669) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53279538286) passed. Remote branch deletion confirmed. No local feature branch. Windows verification includes native tests, package audits, Gitleaks, npm ci --ignore-scripts, npm run verify, npm run demo and npm run test:desktop.

## B16 complete

[Design note](docs/design/B16-approval-policy.md). Complete the recorded acceptance tests and security review before merge.

[Windows feature run](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53280219348) passed six simulated approval matrices, native observation and watchdog checks, the 58 Node tests, cold launch and desktop smoke, builds, formatting, lint, type checks and security scans. The real Windows verification adapter compiled and refused a hidden owner. No interactive Windows Hello verification was attempted in CI. [Security review](docs/security/B16.md) describes the trusted adapter contract and release validation.

[PR #17](https://github.com/AdityaDabgotra/Bolkar/pull/17) merged at 53722db. [Head](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53280520527), [PR checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53280532352), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53280814937) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53280814641) passed. Remote branch deletion confirmed. No local feature branch. Windows verification includes native tests, package audits, Gitleaks, npm ci --ignore-scripts, npm run verify, npm run demo and npm run test:desktop.

## B17 complete

[Design note](docs/design/B17-invoke-click.md). Complete the recorded acceptance tests and security review before merge.

[Windows checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53281676175) passed the UIA invocation and image click tests in a separate fixture, including disarmed, replayed, self-targeting, changed generation, changed layout, stale geometry, denied app and lost focus cases. The 58 Node tests, Electron smoke, cold startup, native tests, build, format, types, lint and audits passed. [Security review](docs/security/B17.md) covers residual OS timing and the deliberately restricted mapping.

[PR #18](https://github.com/AdityaDabgotra/Bolkar/pull/18) merged at 18fe64f. [Head](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53281977345), [PR checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53281984950), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53282301872) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53282302014) passed. Remote branch deletion confirmed. No local feature branch. Windows verification includes native tests, package audits, Gitleaks, npm ci --ignore-scripts, npm run verify, npm run demo and npm run test:desktop.

## B18 complete

[Design note](docs/design/B18-text-shortcuts.md). Complete the recorded acceptance tests and security review before merge.

[Windows checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53282813773) passed the Unicode and keyboard fixture, scope and stop regressions, activation, 58 Node tests, smoke and cold launch, build, lint, formatting, type checks and audits. One approved edit and zero password writes were observed. The final revision repeats the scope and foreground check after UIA property reads. [Manual review](docs/security/B18.md) records target trust and interruption limits.

[PR #19](https://github.com/AdityaDabgotra/Bolkar/pull/19) merged at 992ad19. [Head](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53283208233), [PR checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53283216670), [main](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53283623381) and [cleanup](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53283623385) passed. Remote branch deletion confirmed. No local feature branch. Windows verification includes native tests, package audits, Gitleaks, npm ci --ignore-scripts, npm run verify, npm run demo and npm run test:desktop.

## B19 in progress

[Design note](docs/design/B19-pointer-switch.md). Complete the recorded acceptance tests and security review before merge.

[Windows checks](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53285781189) and [preview](https://github.com/AdityaDabgotra/Bolkar/actions/runs/53285781247) passed at 77be6fd, including 58 Node tests, smoke and cold launch, native tests, build, format, strict types, lint, static checks and audits. Verified actual scrolling, an interrupted drag with one release and no drop, a full drag with one drop and activation across two Windows monitors. The first package was refused on publisher mismatch. The software-device API returned 0x8007007E in both jobs at 944c43a. SetupAPI registered a working display. Immediate activation verification failed in both jobs at 427b3c5. Observing asynchronous foreground activation resolved it without a second dispatch. [Review](docs/security/B19.md). Next after merge, cleanup and main checks is B20.
