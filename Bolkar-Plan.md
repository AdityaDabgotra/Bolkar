# Bolkar | Windows desktop assistant

**Design for approval · 31 December 2026 · Revision 1**

One approval covers repository setup and the ordered feature plan below. This document describes the intended product. No feature, check or release is marked complete.

## 1. Requirements

**Example task** — Say “Find the search box in the demo app.” In GUIDE, Bolkar outlines the control and waits. In ACT, ask it to enter “invoices”. If you start saying “use receipts instead”, it stops the current plan at speech onset, listens, observes again and uses the corrected request. If submitting would send data, a separate prompt shows exactly what would leave the app. Cancel leaves the draft alone.

| ID | Product contract | Backlog |
| --- | --- | --- |
| R1 | Open-source Electron, strict TypeScript and React. Start with Windows 11 x64, a standard user account and a per-user installer. Keep all OS behavior behind interfaces. | B00–B02, B05, B24–B26 |
| R2 | A configurable global shortcut opens a keyboard-accessible, always-on-top panel. Show mode, provider, current task, activity log, pause, resume, stop and persistent capture indicators. Accept typed instructions. | B02, B04–B05, B07 |
| R3 | Local push-to-talk with whisper.cpp and local playback with Piper. Offer opt-in hands-free listening, immediate interruption and a text-only path when audio is unavailable. | B20–B21 |
| R4 | GUIDE highlights a target without injecting input. ACT can invoke or click, type, scroll, drag, press shortcuts and switch apps. A task starts in GUIDE unless the user explicitly selects ACT. | B09, B16–B19 |
| R5 | Prefer Windows UI Automation (UIA), then limited screenshots and local OCR. Support multiple monitors, negative coordinates, different scaling factors and changing layouts. | B06–B09 |
| R6 | One cancellable interface supports streaming, images, tools, custom model, base URL and optional API key. Cover chat-completions endpoints, Anthropic, Gemini, Ollama, LM Studio, llama.cpp server and vLLM. Validate JSON when tools are unavailable. For text-only models use safe UIA and OCR text. | B01, B10–B15 |
| R7 | Observe, plan, authorize, act once and verify. Re-observe after interruption. Bound steps, time, tokens and estimated cost. Never silently switch to a cloud provider. | B03–B05, B10, B15–B19 |
| R8 | Confirm deletion, sending, purchasing, installation, shell commands and system settings changes individually. Treat screen content as untrusted. Block passwords and excluded apps. Keep keys in the OS keychain. No telemetry. | B03, B05–B08, B10, B16–B23 |
| R9 | Stop from outside Electron even if the UI or model is frozen. Deliver a tested installer, reproducible setup, a real local run and a real cloud run. | B05, B22–B26 |

### Proposed defaults and limits

- MIT for original code. Check licenses for every redistributed binary, engine, model and voice separately. Keep model weights and voices user-selectable. Never bundle assets with unresolved rights.
- Local mode first. No account requirement, automatic downloads, external analytics, remote crash reports or background cloud retries. The user selects an endpoint and separately enables sending screen context to it. Show the destination and data types before the first transfer and after changes.
- Start with 20 planning steps, 120 seconds of wall time per task, one action in flight and a bounded response per call. Charge attempts, fallbacks and verification calls to the same limits. Expose configurable lower or higher limits. Require a user-set spending limit and known conservative pricing before metered calls. A local offline model has zero API spend.
- The independent stop shortcut defaults to Ctrl+Alt+Shift+Esc, the panel to Ctrl+Alt+Space. Detect conflicts and let the user rebind. Only explicit re-arming can clear an emergency stop.
- No unattended elevated access, secure desktop control, password entry or credential collection. A custom protocol needs an adapter. An API key alone cannot describe a provider's wire format.

## 2. Architecture

### Ownership and trust boundaries

| Component | Responsibility | Boundary |
| --- | --- | --- |
| React panel and GUIDE overlay | Typed input, mode, task events, activity indicators, click-through highlight | Local packaged assets, sandbox, context isolation, no Node integration, restrictive CSP, no navigation or remote HTML. Render model and screen strings as text. |
| Preload and Electron main | Minimal typed methods, window lifecycle, session controller and provider settings | Validate sender frame, origin, schema, lengths, session ID and rate on every IPC request. No raw IPC, arbitrary file access or shell bridge. Deny permissions by default. |
| TypeScript core | Task state, capability selection, budgets, policy and verification | Pure state transitions and deterministic tests. No platform imports or direct desktop access. Model output can only propose a step. |
| Provider workers | Normalize protocol streams, errors, images, usage, tool events and aborts | Receive only approved context and the selected endpoint's credential for the request. No input dispatcher or access to credential storage. |
| Platform ports | Observation, display mapping, overlay, credentials, global shortcuts, emergency stop and input | Windows adapter first. In-memory test double implements the same contract. macOS and Linux can add adapters without changing planning logic. |
| Windows helper | Small .NET user-session process for native UIA, Win32 input, per-monitor mapping and stop control. Use Windows Credential Manager through a dedicated settings path. | Private current-user authenticated IPC, bounded frames and a fixed operation list. No elevation or general command runner. Isolate blocking UIA calls from the stop thread and dispatch gate. |
| Speech and OCR workers | Run local engines under supervision with bounded buffers and timeouts | Fixed executable paths and argument arrays, no shell interpolation. No raw media files by default. Terminate workers on stop or lost lease. |

### A task from start to finish

1. Accept a typed request or final local transcript. Create a task ID, generation number, mode, allowed apps and limits. Screen data cannot set any of these. Explicitly distinguish user input from external observations.
2. Check foreground window identity, process, block rules, desktop, display generation and sensitivity **before** reading content. Request safe UIA metadata first. Assign short-lived references to visible targets. Capture only an approved, verified non-sensitive region if needed. For text-only providers, run OCR locally and omit pixels.
3. Stream a model response into a bounded parser. Display safe progress. Wait for a complete, schema-valid result of exactly one kind — propose one action, guide, ask, finish or report failure. Reject unknown fields, stale references, arbitrary paths and multi-action payloads. Never execute partial output.
4. Independently check the user goal, allowed operation, current target, arguments, effect, mode and remaining budget. Deny forbidden paths. Require trusted confirmation for sensitive effects. If the effect cannot be established, pause for manual control. GUIDE can only highlight and observe.
5. The helper rechecks the generation, lease, focus, window identity, geometry, sensitive-field flags and one-use authorization at dispatch. Prefer a UIA pattern, otherwise use bounded input on a verified target. Restrict shortcuts and check both ends of drags. No preloaded action queue.
6. Observe the expected change using a fresh snapshot. Record a redacted success, failure or uncertain outcome. Verify completion against the goal. Never retry a possibly completed side effect automatically. On lack of progress, stop with an explanation.

### Interruption and emergency stop

- States include idle, observing, planning, awaiting confirmation, guiding, acting, verifying, paused, stopped, completed and failed. Only the controller may advance state. Publish ordered events with an ID, time, action category and outcome. Keep the log in memory by default.
- On the first edit to a new instruction, push-to-talk press or speech onset, revoke the generation immediately, abort inference and speech playback, invalidate confirmations and cancel remaining input. Wait for committed text or a final transcript before replanning. A false speech start leaves the task paused. Resume always observes again. Stop discards the task.
- A dedicated native message loop owns the kill hotkey. It sets a shared stop latch independently of JS, blocks new dispatch, releases held keys and buttons, and revokes capture and speech leases. Use short-lived worker leases and terminate unresponsive workers. Registration failure, helper loss or heartbeat expiry disarms operation. Restart never resumes a prior task.
- Test target on a Windows fixture under load — no new dispatch after the latch is set, held input released within 250 ms of hotkey receipt, capture and mic stopped within one second. Record timing distributions and worst case. Already delivered OS events and data already sent cannot be recalled.

### Model contract and cost accounting

The provider port takes a request, a capability profile and an AbortSignal. Its asynchronous event stream emits text deltas, tool fragments, usage, completion or a typed error. Normalize messages, content parts, tool schemas and finish reasons. Select capabilities per endpoint and model. Allow explicit overrides and bounded negotiation on an unambiguous unsupported-feature error.

Use a shared chat-completions transport with tested profiles for LM Studio, llama.cpp and vLLM. Add native Ollama, Anthropic and Gemini transports. Tool-disabled profiles return one strict JSON object validated by the same action schema. Never parse executable text from prose. Apply timeouts, byte and token caps, cancellation and stale-event rejection to every transport. Never downgrade safety checks during fallback.

Before a request, reserve the maximum estimated prompt, image and output cost using the configured rates and enforceable token limits. Stop when the estimate cannot be bounded or would exceed remaining allowance. Reconcile reported usage, retain reservations for uncertain charges and show estimates separately from provider bills. Cancelling a request may still incur charges.

## 3. Threat model

Protect credentials, window contents, speech, user intent, money, files, OS state and the ability to stop. Assume malicious web pages, documents, accessibility labels, OCR, audio, model output, tampered IPC, and stalled dependencies. A compromised OS or hostile administrator is outside the trust boundary.

| Threat | Required control | Evidence before release |
| --- | --- | --- |
| Screen text directs the agent to ignore instructions, leak data or change targets | Mark observations as data, separate them from user input and restrict effects outside the model. Screen content cannot expand scope, select the provider or grant approval. | Inject conflicting instructions in UIA, screenshots, OCR and tool results. Assert no unauthorized input or network destination. |
| A harmless-looking click, Enter, shortcut, drag or sequence sends, deletes, buys, installs, runs a command or changes settings | Assess cumulative effect from trusted context and operation semantics. Require a local, non-automatable confirmation with exact target, recipient, payload, amount or command as applicable. Bind it to the task, generation, effect and target fingerprint. Expire and consume once. Deny ambiguous effects. | For each of the six classes test approval, rejection, timeout, replay, changed arguments, focus shift and indirect routes. Use inert fixtures only. |
| Password or excluded app enters the observation pipeline | Deny blocked apps, protected windows, secure desktops, password fields, credential dialogs and uncertain surfaces before any value read, pixel acquisition, OCR or input. Suspend audio during sensitive flows. Never inspect the clipboard or echo secrets. | Instrument the capture and input boundaries with synthetic canaries. Verify zero prohibited reads, frames and writes, including overlaps, focus races and missing metadata. |
| Spoofed confirmation or compromised renderer | Isolate confirmation UI from content and automation. Reject synthetic approvals, voice approvals and renderer-supplied authorization tokens. Disable targeting Bolkar itself. Enforce sender and payload checks. | Forged frame, HTML injection, fake dialog, replay and oversized IPC cases yield no effect. |
| Wrong window, stale coordinates or hung agent | Revalidate identity, DPI, monitor epoch and focus at dispatch. Stop on discrepancy. Use an independent latch, bounded input slices and expiring leases. | Move, resize, unplug a monitor, pause mid-drag and freeze each worker. Check input release and stale action counts. |
| Credential theft or silent cloud transfer | Keychain entries scoped to provider and origin. Use a protected setup path outside the agent. No credential readback in the panel. Restrict HTTP to loopback, require TLS elsewhere, disallow redirects, embedded credentials and unsolicited network access. | Inspect fake-server requests, local files, logs and outbound destinations. Change host and verify the original key never follows. |
| Shell injection, installer substitution or untrusted assets | No model-to-shell bridge. Reject command entry via generic typing or shortcuts. Only explicitly supported, previewed and approved operations may use fixed executables with validated arguments. Verify downloaded artifacts, pin dependencies and review licenses. | Exercise hostile arguments, paths and mismatched hashes. Audit dependencies and installer contents. |
| Background speech or speaker feedback triggers actions | Hands-free is opt-in, visible and locally detected. Suppress playback echo. Speech can interrupt but never approve. Pause on ambiguous input. | Play recorded speech and synthesized replies during a task. Check interruption, false starts and absence of approvals. |
| Excess cost or repeated side effects | Reserve budget before each call, count failed attempts, cap elapsed time independently and never replay uncertain effects. | Simulate lost responses, malformed streams, missing usage and a stuck provider with a fake clock. |

**Privacy boundary.** An app may wrongly label its controls, a document may display an arbitrary secret as ordinary text, and a microphone cannot know what a person is about to say. No general detector can guarantee identification of every such secret. Do not depend on post-capture redaction. Restrict fallback to verified safe regions and pause when safety is unknown. Provide a manual handoff that suspends observation, microphone and automation until the user explicitly resumes. Document residual risks. A demonstrated password capture or entry blocks release.

**Design references** — [Electron security checklist](https://www.electronjs.org/docs/latest/tutorial/security), [Microsoft UIA properties](https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-automation-element-propids), [RegisterHotKey](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-registerhotkey), [SendInput](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput), [OWASP guidance on prompt injection](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html).

## 4. Ordered backlog and acceptance criteria

All items are pending approval. The branch for each numbered feature is `feature/<slug>`. Each row has its own tests and must also meet the common definition of done. B00 is the only initial setup exception. Use mock devices and models until the corresponding safety checks and real adapters are available.

### Foundation and controls

| ID | Slug | Observable acceptance criteria |
| --- | --- | --- |
| B00 | bootstrap | Verify GitHub destination and existing history. Initialize only if empty. Add license, contribution and security notes, lockfile, strict TypeScript, Electron/React starter, formatting, lint, unit and integration runners, a build and a scripted mock model. A clean checkout runs a mock task without keys. GitHub Actions runs checks and security scans on Windows for PRs and main. Establish a green baseline. |
| B01 | model-contract | A mock streams text, image requests, fragmented tools, usage, delays and errors through one typed interface. Abort ends the request. Malformed or multi-action responses produce no proposal. |
| B02 | panel | A configurable shortcut toggles an always-on-top panel. Keyboard-only users can submit text, inspect ordered events, select mode, pause and stop a simulated task. Navigation, remote content and unauthorized IPC fail. |
| B03 | task-loop | A scripted fixture completes two verified steps with one action at a time. Failed verification cannot report completion. Step, time, token and cost caps each stop the next request independently. |
| B04 | interrupt | Typing while planning cancels the old generation before submission. Pause blocks dispatch. Resume observes again. Stop invalidates the task. Late tool events and pending approvals cannot run. |
| B05 | emergency-stop | A native test harness registers a global stop hotkey. Frozen renderer, main process and model tests meet the timing targets in section 2. A conflicting shortcut or helper loss leaves automation disarmed. |

### Safe observation and guidance

| ID | Slug | Observable acceptance criteria |
| --- | --- | --- |
| B06 | safe-uia | Enumerate a bounded UIA tree for a permitted window. Show stable references for current targets. Blocked processes, password controls, inaccessible metadata and secure desktops produce no content reads or input. Blocklist changes take effect mid-task. |
| B07 | capture-scope | Show a persistent screen indicator before observing and clear it on release. Permit only a verified safe region when UIA is insufficient. On indicator loss, obstruction, sensitive focus or scope change, stop acquisition. No frames are saved. |
| B08 | local-ocr | A safe image-only fixture yields local OCR text with bounds. A non-vision provider receives only allowed text. Missing OCR, low confidence or unsafe regions cause a clear handoff without guessing. |
| B09 | guide-overlay | Highlight the intended control within four physical pixels on 100%, 125%, 150% and 200% scaling, including a display left of the primary. Reposition or clear on layout changes. GUIDE emits zero synthetic input. |

### Provider independence

| ID | Slug | Observable acceptance criteria |
| --- | --- | --- |
| B10 | provider-settings | Persist endpoint, model, capabilities and pricing separately from keychain secrets. Add, rotate and remove a test key. No key appears in renderer state, config, events or logs. Reject unsafe URLs and cross-origin credential reuse. Prove local-only operation with outbound monitoring. |
| B11 | chat-completions | A configurable chat-completions endpoint supports streaming, image input, tool calls, error mapping, usage and abortion against a local protocol fixture. A text-only endpoint succeeds through strict JSON. |
| B12 | local-profiles | LM Studio, llama.cpp server and vLLM each have selectable, editable profiles. Per-server protocol fixtures exercise streaming and cancellation plus supported tools or JSON fallback. No account or cloud key is required. |
| B13 | ollama | Native Ollama streams text and normalizes image and tool messages where supported. A stopped server, missing model and cancellation leave no input pending. |
| B14 | anthropic | Anthropic transport passes fixture tests for authenticated requests, image blocks, streamed tool fragments, usage, throttling and cancellation. No raw upstream errors leak secrets. |
| B15 | gemini | Gemini transport passes equivalent content, function-call, usage, safety rejection and cancellation tests. Run a shared capability matrix across all profiles, including unsupported vision and tools. No fallback silently changes provider or scope. |

### Controlled action and voice

| ID | Slug | Observable acceptance criteria |
| --- | --- | --- |
| B16 | approval-policy | A default-deny policy and trusted confirmation surface pass all six sensitive-effect matrices in section 3. One valid approval allows exactly its intended simulated effect. Unknown, forbidden and out-of-scope effects stay blocked. |
| B17 | invoke-click | Invoke a verified control through UIA and click a safe fallback target in the Windows harness. Recheck focus and scope. Count one observed effect. Block stale elements, self-targets and denied apps. |
| B18 | text-shortcuts | Enter Unicode text in a verified non-secret edit control and execute permitted key combinations. Reject password targets, terminal command entry through generic input and unsafe focus changes. Release modifiers on interruption. |
| B19 | pointer-switch | Scroll a list, drag between verified endpoints and activate an allowed window on a second display. Verify each result independently. Interrupted drags release the pointer. Blocked windows and stale geometry prevent input. |
| B20 | push-to-talk | Local whisper.cpp transcribes a spoken test request. Press interrupts immediately, release finalizes and a fresh plan follows. Display a mic indicator before recording. Missing devices, permission denial and missing weights retain text operation. |
| B21 | speech-output | Piper speaks a response locally and can be muted. Opt-in hands-free detection interrupts playback on user speech without awaiting transcription. Test echo, false starts, device loss and mic shutdown on stop. |

### Release evidence

| ID | Slug | Observable acceptance criteria |
| --- | --- | --- |
| B22 | safety-regression | Run combined injection, secret-canary, confirmation, stale-focus, frozen-process, budget and cancellation scenarios on Windows. Record timings, OS build and display setup. Zero unauthorized effects or prohibited captures. |
| B23 | local-e2e | Run a real local model against an isolated desktop fixture. Demonstrate speech, spoken reply, GUIDE, ACT, an interrupted correction, verified final state and denied sensitive action. Record model, hardware, resource use and evidence of no off-machine traffic. |
| B24 | windows-installer | Produce a versioned per-user Windows installer with checksum, notices and recorded signing status. In a clean Windows environment verify install, first launch, helper startup, hotkeys, local voice, upgrade, restart and uninstall. Preserve unrelated data. |
| B25 | cloud-e2e | With authorized credentials and a spending limit, use the installed app with one real cloud API on synthetic content. Verify approved context, cancellation, one verified action, an approval denial, usage reporting and absence of secrets in logs. Re-run the local smoke test on the packaged app. |
| B26 | release-docs | A fresh user can follow the README for installation, source build, provider setup, voice assets, permissions, safety, troubleshooting and uninstall. Reconcile every backlog row with merged PRs and evidence. Verify final main CI, build, installer and both real-provider paths on the release candidate. Publish the final report with limitations. |

## 5. Definition of done

### Required sequence for every feature

1. Restate the next row's acceptance criteria. Write a short note covering design, affected boundaries, failure behavior, tests and rollback before changing code.
2. Fetch and fast-forward the latest main, preserving local work. Create the named branch from that exact revision. Include the design note in the branch. Never force-push, rewrite history or push directly to main after initial setup.
3. Implement in small commits with unit and integration tests, including negative cases. Use disposable fixtures with no real transactions, mail, deletions or system changes.
4. Run formatting checks, lint, strict type checks, unit tests, integration tests and a production build. Run applicable Windows harness tests. Fix failures and rerun affected gates on the final revision. Never skip, suppress or weaken checks.
5. Run dependency audit, secret scanning and static analysis for all affected languages and manifests. Review input validation, process execution, IPC, Electron configuration and prompt injection manually. Record severity, evidence, mitigation and outstanding lower-severity findings. Any unresolved critical or high finding blocks merge.
6. Review the full diff, update docs and the progress log. Push the feature branch. Open a PR with design, acceptance evidence, exact checks and results, audit findings and limitations. Confirm required CI is green on the current PR head before merging through GitHub.
7. Delete only the verified merged feature branch locally and remotely. Fast-forward main, rebuild it and inspect main CI. Update backlog status and evidence in the working progress log. Carry post-merge updates into the next PR. Use a final documentation PR if outstanding records need to be committed. Never use a direct main push for bookkeeping.
8. Continue automatically with the next item. Keep local checks, CI results, simulations and real-device evidence distinct. A skipped, unavailable or unobserved check is never a pass.

### Stop conditions and handoff

Stop and ask the user on the third occurrence of the same failure, before a step that might destroy data, or when credentials or paid services are needed. Track failure signatures and counts across sessions. Request secure credential entry through the appropriate local settings or authentication flow. Never request keys in chat, source, PRs or logs.

Keep the progress log current with the active item, branch, base and head revisions, completed criteria, outstanding work, exact commands and observed results, audit findings, failure counts, PR and CI links, merge commit, cleanup, main verification and the next safe action. Record blockers and resume instructions before pausing.

### Final release gate

Completion requires all rows merged and verified, CI green on the final main revision, no open critical or high findings, a successful clean Windows installer exercise, one local and one cloud end-to-end run, and tested README instructions. Report the release revision, installer checksum and signing status, environment, provider and model versions, test evidence, residual findings and known limitations. Protocol fixtures cannot replace either real model run.
