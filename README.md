# Bolkar

A Windows-first, open-source desktop assistant in development. The Electron and React panel can run an offline search simulation in a sample window. It cannot see or control your desktop.

[Plan and acceptance criteria](Bolkar-Plan.md) · [Progress](PROGRESS.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

## Development

Use Node 24 with npm. The keyless command-line demo needs no dependencies.

```powershell
node scripts/demo.mjs
npm test
```

Use the following commands for a clean checkout.

```powershell
npm ci --ignore-scripts
npm run verify
npm start
```

The first desktop launch may download the Electron runtime. Type a task and press Enter or select **Run**. The current fixture always locates Search regardless of the text. GUIDE highlights the field and ACT simulates a click. Both stay within the sample window.

**Ctrl+Alt+Space** toggles the panel. Use `npm start -- --panel-key=K` to select Ctrl+Alt+K for that launch. Supported keys are Space and single capital letters A through Z. If registration fails the panel remains open and reports the conflict.

Use Tab and Shift+Tab to move between controls, arrow keys to choose a mode and Space to pause, resume or stop. Editing a running task pauses the simulation. Rerunning it starts a fresh log. Run `npm run build` then `npm run test:desktop` to exercise the Electron smoke test on an interactive Windows session.

No AI credentials are needed. The installer, voice, screen observation, cloud connections and real actions are future milestones.

Run `gitleaks git --redact --no-banner .` separately for the history scan. The verification script runs formatting checks, lint, strict TypeScript checks, unit and integration tests, the production build, desktop source checks and the dependency audit.

## License

MIT for the original code. Models, voices and external software carry their respective licenses.

## Model interface

Implement the Model interface in [model.ts](src/core/model.ts) and pass a request and an AbortSignal to collect. The [scripted mock](src/core/scripted.ts) supplies deterministic events for unit tests. It accepts text and synthetic image data. It can delay a reply or simulate a provider failure.

For tool and JSON requests the current schema accepts only a highlight proposal for a supplied target, for example `{"action":"highlight","target":"search"}`. In text mode the same bytes stay plain text. No proposal executes a desktop operation. See [the tests](tests/model.test.ts) and [review](docs/security/B01.md) for the failure cases.

## Task loop

[runTask](src/core/loop.ts) takes trusted observation, planning, authorization, action and verification callbacks. It reserves per-call ceilings before planning and reports a terminal reason, attempted plans, verified actions and retained charges. Costs are integer millionths of the configured currency. The [integration fixture](tests/loop.integration.ts) demonstrates two simulated steps with zero API cost. The panel runs this controller against a synthetic window. The first edit cancels the old plan and blocks Resume until you submit the replacement. Pausing without editing preserves the original deadline and remaining allowance. Resume observes the sample again. Stop discards the session.
