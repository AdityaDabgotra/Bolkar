# Bolkar

A Windows-first, open-source desktop assistant in development. The Electron and React panel can run an offline search simulation in a sample window. It cannot see or control your desktop.

[Plan and acceptance criteria](Bolkar-Plan.md) · [Progress](PROGRESS.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

## Development

Use Windows 11 x64, Node 24 with npm and the .NET 10 SDK. The .NET runtime is required for the development helper. The keyless command-line demo needs only Node. The first integration test run restores the Windows OCR libraries and English model through NuGet.

```powershell
node scripts/demo.mjs
```

Use the following commands for a clean checkout.

```powershell
npm ci --ignore-scripts
dotnet restore native/Observe.Tests --locked-mode
npm run verify
npm start
```

**Emergency stop** — Ctrl+Alt+Shift+Esc stops the helper and closes the demo. Restart explicitly to rearm. If the key combination is already registered, startup fails closed. Keep the panel shortcut separate from this emergency shortcut. The helper expires its lease if Electron’s main thread stops sending heartbeats for 750 ms. A frozen Electron window may not disappear until its event loop resumes.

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

## Windows helper

The Windows-only [watchdog](platform/windows/stop.ts) launches a fixed [native executable](native/Stop/Program.cs) with inherited pipes. Run `dotnet run --project native/Stop.Tests -c Release` with the app closed to check hotkey registration, conflicts, lease expiry and simulated input release. The Windows jobs also run a separate Electron process with its main event loop deliberately stalled. No capture, live model or desktop input is enabled yet.

## Windows accessibility fixture

Run `dotnet run --project native/Observe.Tests -c Release` on an interactive Windows desktop. The test creates its own foreground window and verifies a button, stable references and rejection of a password field. The [metadata reader](native/Observe/WindowsSource.cs) collects roles and bounds only. The panel remains disconnected until explicit observation consent, indicators and scope checks are available. See [the safety review](docs/security/B06.md).

## Capture safety

The Windows fixture displays an **Observing** badge before requesting its synthetic image. It checks the approved client region, confirms the expected pixel color and releases the indicator. A blocked, obstructed, stale or changed target causes a handoff without a full-screen fallback. The panel still uses the sample task. See the [capture limits and review](docs/security/B07.md).

## Local text recognition

Run `npm run test:integration` for the full image-to-model fixture. A generated image is read locally with Tesseract. Word boxes use physical desktop coordinates, including negative origins. The text-only adapter strips geometry and passes just the words as untrusted data. Missing English data, a changed target, any word below 85 confidence or an out-of-region box returns a handoff. The confidence threshold is a project setting, not a probability.

This milestone tests the worker and the provider bridge on synthetic content. The panel still has no permission to read third-party windows. [OCR review](docs/security/B08.md)

## GUIDE overlay

The Windows accessibility fixture also outlines its own button. The orange border should leave keyboard focus with the button and vanish when the window moves or access is revoked. The test measures native window edges, checks for unexpected input and exercises negative desktop origins and four scale factors. The interactive panel remains a simulation while the worker and permission flow are being connected.

See the [overlay design](docs/design/B09-guide-overlay.md) and [test limits](docs/security/B09.md).

## Provider settings on Windows

Run `npm run build` first. Create a public settings file named `local.json` outside the repository. For example, to configure a local chat-completions server use the following structure. The model string must match the name served on your machine.

```json
{
  "protocol": "chat",
  "endpoint": "http://127.0.0.1:1234/v1",
  "model": "local-model",
  "local": true,
  "images": false,
  "tools": false,
  "inputPerMillion": 0,
  "outputPerMillion": 0
}
```

```powershell
npm run settings -- save C:\path\to\local.json
```

This writes the active, nonsecret profile to `%APPDATA%\Bolkar\provider.json`. Rates are USD per million tokens. The supported protocol names for settings are `chat`, `ollama`, `anthropic` and `gemini`. Configuring a profile alone does not activate the desktop agent.

Local profiles accept 127.0.0.1, [::1] or localhost. The latter becomes numeric IPv4 loopback. Remote profiles require `local` set to false, an HTTPS DNS hostname and a public IPv4 address. Omit credentials, query strings and fragments. Redirects are rejected. A loopback server can itself use the internet, so verify the inference server's privacy settings separately.

When the selected endpoint requires authentication, run `npm run settings -- key` and enter the API key in the native Windows dialog. Run the same command to rotate it. To remove that endpoint's saved key, explicitly run `npm run settings -- remove-key`. Switching protocol, address, port or base path selects a separate credential. Reselect the old profile to remove its key. Never put a key in a JSON file, terminal argument, task or issue.

See the [settings review](docs/security/B10.md) for the tested boundaries.

## Chat-completions adapter

Set `protocol` to `chat` and supply the API root including any version prefix such as `/v1`. Bolkar appends `/chat/completions`. Set `tools` to false for endpoints that need a JSON-only proposal and `images` to false for text-only models. The adapter expects streamed responses with one choice. It validates each completed proposal against the allowed targets.

Run `npm run test:integration` to exercise [the loopback protocol fixture](tests/chat.integration.ts). It inspects synthetic image input, sends a split Unicode reply and a fragmented function call, rejects malformed proposals, and observes cancellation at the socket. This verifies the adapter independently of the demo panel. See the [protocol review](docs/security/B11.md).

## Choose a local server

Start your server and load a model using its own controls. Run one of the following profile commands, replacing `my-model` with the identifier the server exposes. Each selection replaces only the active public profile. List available presets with `npm run settings -- list`.

| Server | Select profile | Initial API root |
| --- | --- | --- |
| [LM Studio](https://lmstudio.ai/docs/developer/openai-compat) | `npm run settings -- local lm-studio my-model` | `http://127.0.0.1:1234/v1` |
| [llama.cpp server](https://github.com/ggml-org/llama.cpp/tree/master/tools/server) | `npm run settings -- local llama-cpp my-model` | `http://127.0.0.1:8080/v1` |
| [vLLM](https://docs.vllm.ai/en/latest/serving/openai_compatible_server/) | `npm run settings -- local vllm my-model` | `http://127.0.0.1:8000/v1` |

To edit a profile, rerun the selection command with the new arguments. The following example uses a different port and enables tool calls. Add `--vision` only for a server and model that accept images. Omit both flags for text and JSON proposals.

```powershell
npm run settings -- local llama-cpp my-model --endpoint=http://127.0.0.1:9090/v1 --tools
npm run check:local
```

The optional check sends a fixed readiness prompt, accepts a streamed reply and prints a status message. It never opens the keychain or reads your desktop. It requires a keyless loopback server accepting the chat-completions streaming format. If it fails, check the exact model name, port, API prefix, server logs and streaming support. [Profile test coverage](docs/security/B12.md)

## Native Ollama

Select the name of a model already available on your local Ollama server. Run the following commands with your own model identifier.

```powershell
npm run settings -- local ollama my-model
npm run check:local
```

The preset uses `http://127.0.0.1:11434` and adds `/api/chat`. To change the root, pass `--endpoint=http://127.0.0.1:PORT` with your port number. Add `--tools` or `--vision` only when the model supports those features. With tools off, the planner requests JSON and checks the proposed target. If a model is missing, verify the name and server status. Bolkar does not download weights or send the request to another provider.

Local mode refuses explicit cloud model suffixes. Check your server settings and model provenance separately because a loopback process can forward data. See the [Ollama review](docs/security/B13.md).

## Anthropic Messages

Use `anthropic` as the protocol, your exact model identifier, an HTTPS API root ending in `/v1` and `local` set to false for a remote provider. The adapter appends `/messages`. Enter accurate rates for the selected model. Save the profile with `npm run settings -- save C:\path\to\profile.json` and use `npm run settings -- key` for the native key dialog. Keep production secrets out of the repository, terminal and task history.

The adapter streams text, base64 images and a single highlight tool. Turn off tools when a model only supports JSON. The offline fixture uses a randomly generated header value. It does not require an Anthropic account. [Adapter review](docs/security/B14.md)

## Gemini and provider selection

Use `gemini` as the protocol and an API root such as `https://generativelanguage.googleapis.com/v1beta`. Enter the bare model identifier, without a `models/` prefix. Set `local` to false for remote use, enter the model's rates and configure its key through the Windows dialog. The adapter uses the streaming content route. A prompt block, unsafe candidate, incomplete response or extra function call prevents a proposal.

The [provider selector](platform/providers/provider.ts) supports four wire protocols. LM Studio, llama.cpp and vLLM use the chat-completions protocol with individual presets. `npm run test:integration` exercises all seven options using loopback servers. Tests check the endpoint, approved target, local OCR fallback, image capability and tool selection. They do not verify access to a production account. The desktop panel remains in demo mode. [Provider review](docs/security/B15.md)

## Sensitive actions

The Windows worker includes a one-use approval gate. A trusted application adapter must identify the exact effect, application and target. Sending, deleting, purchasing, installing, executing a command or changing a setting requires an individual Windows Hello verification. Missing verification, an unclear effect, a protected app, a changed target or a 30-second timeout blocks the operation. Speech, typed chat and screen instructions cannot approve it.

The approval tests apply only simulated effects and use a test consent port. No executable, installer or transaction is launched. The demo panel is still disconnected from desktop dispatch. A human Windows Hello exercise on a configured device remains a release check. See the [policy review](docs/security/B16.md).

## Windows input fixture

Run the following only on an isolated, interactive Windows 11 x64 test desktop with Bolkar closed. It registers the emergency stop shortcut, opens a disposable window, moves the real mouse pointer and sends a click. Keep other windows out of the way and avoid using the keyboard or mouse during the run.

```powershell
dotnet run --project native/Observe.Tests -c Release -- --input-tests
```

The fixture counts a button invocation and a click on an image separately. It rejects stale controls, lost focus, inactive leases, replayed requests, blocked programs and the worker itself. Only controls enrolled by the fixture are eligible. The demo panel cannot issue input to other applications. [Windows input review](docs/security/B17.md)

### Unicode and shortcuts

The isolated input test also writes a synthetic multilingual value to a focused edit control using UI Automation. It verifies Ctrl+A and Ctrl+End using the fixture's actual selection and caret. It neither reads the clipboard nor types into a terminal. The test replaces the control with a password box and checks that no password-change event occurs. Use the isolated test desktop described above. [Text input review](docs/security/B18.md)

### Pointer actions and display switching

The isolated input test also scrolls a list and performs an interrupted drag followed by a full drag. The fixture reports its actual scroll position, button releases and completed drops.

To exercise window switching, use a disposable interactive desktop **with two displays in Extend mode**. Close Bolkar, then run the following command. It moves the real pointer, sends input to the test app and changes the foreground window.

```powershell
dotnet run --project native/Observe.Tests -c Release -- --dual-input-tests
```

The test checks that Windows assigns the two fixture windows to different monitors. It rejects changed layout and a blocked app, then checks the active window independently. On a single-display developer machine it stops before dispatch. The hosted CI job alone provisions a virtual screen when needed. Do not run the CI provisioning script on a personal machine.

The CI lab uses USB Mobile Monitor Virtual Display (usbmmidd v2), copyright 2014–2021 Amyuni Technologies Inc. The vendor's license remains in the downloaded package. Bolkar does not ship the driver or run its installer. See the [test environment and security review](docs/security/B19.md).
