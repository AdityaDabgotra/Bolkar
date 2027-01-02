# B12 | Local server profiles

**Acceptance** — Select and edit LM Studio, llama.cpp server and vLLM profiles. Stream a reply and cancel a pending request for each server. Test tool-capable profiles and validated JSON when tools are disabled. No remote account, key or network discovery is required.

**Design** — Provide named templates through the existing settings CLI. The caller supplies the model name and can override the local root URL and explicitly opt into vision or function calling. Start with text and JSON. Reuse the chat-completions adapter and strict local profile parser. Persist the active profile in the same public store. Do not probe servers or download models on selection.

**Tests** — Exercise all three presets through a real CLI child with an isolated settings directory and three independent disposable HTTP fixtures. Reject unknown names, malformed options and off-loopback overrides. Verify fragmented responses, both planning paths and server-side closure during cancellation. Roll back with a reviewed revert. Existing public profiles remain usable.

## Desktop startup correction

After a second intermittent startup problem, the diagnostic stage identified the local document load. Use an isolated standard custom scheme for a closed set of preloaded resources. The browser requests exact GET URLs and cannot specify a filesystem path. Keep every navigation, popup, CSP, isolation and freeze assertion. Add assertions for the loaded page and its resources. Fail closed on an unexpected URL.

## Cold launch experiment

Model a synchronous 1.2 second delay at hidden window construction. Require the real panel to load and remain available. The independent freeze test must still terminate a live panel on heartbeat expiry. Diagnose only fixed stage labels and numeric codes. If construction competes with the 750 ms lease, move that work before arming while keeping all navigation, visibility and commands gated on successful watchdog registration.
