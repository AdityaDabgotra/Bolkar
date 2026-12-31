# Bolkar

A Windows-first, open-source desktop assistant in development. The first milestone is an offline Electron and React demo that locates a search field in a sample window. It cannot see or control your desktop.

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

The first desktop launch may download the Electron runtime. Select **Run demo** to see the sample search field outlined and three task events. No AI credentials are needed. The installer, voice, screen observation, cloud connections and real actions are future milestones.

Run `gitleaks git --redact --no-banner .` separately for the history scan. The verification script runs formatting checks, lint, strict TypeScript checks, unit and integration tests, the production build, desktop source checks and the dependency audit.

## License

MIT for the original code. Models, voices and external software carry their respective licenses.

## Model interface

Implement the Model interface in [model.ts](src/core/model.ts) and pass a request and an AbortSignal to collect. The [scripted mock](src/core/scripted.ts) supplies deterministic events for unit tests. It accepts text and synthetic image data. It can delay a reply or simulate a provider failure.

For tool and JSON requests the current schema accepts only a highlight proposal for a supplied target, for example `{"action":"highlight","target":"search"}`. In text mode the same bytes stay plain text. No proposal executes a desktop operation. See [the tests](tests/model.test.ts) and [review](docs/security/B01.md) for the failure cases.
