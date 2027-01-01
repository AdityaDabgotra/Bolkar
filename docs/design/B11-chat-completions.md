# B11 | Chat completions

**Acceptance** — Use a custom base URL, model and optional key with an actual local HTTP fixture. Cover streaming text and images, fragmented tools, usage, errors and cancellation. A text-only endpoint must return validated JSON for a proposed step.

**Design** — Implement Model in the provider layer over the existing scoped transport. Bound UTF-8 decoding, SSE frames and total response size. Require one choice, a compatible finish reason and explicit stream completion. Emit a single normalized highlight proposal at most. If the profile has no tools, the planner selects JSON before calling the endpoint. Image support is explicit. A failed request must never trigger a provider change or expose a response body in errors.

**Tests** — Use a disposable loopback server and inspect its requests. Split UTF-8 across writes, simulate early EOF, malformed events, excess calls, throttling and a hung stream. Check client abort at the socket. Reuse the strict collector to reject unapproved targets. Roll back via reviewed revert without touching saved settings.
