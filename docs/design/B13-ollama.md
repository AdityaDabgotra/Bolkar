# B13 | Native Ollama

**Acceptance** — Exercise native streaming text, image input and tools. Cover missing models, a stopped server and interruption with zero pending input. Text-only profiles keep the existing validated JSON fallback.

**Design** — Select a loopback Ollama preset or configure an explicit endpoint. Use the native chat route, a bounded line decoder, usage counters and one validated highlight function. Never pull weights, send images to an incompatible profile or change endpoints on failure. Reuse the scoped transport. Expose the native adapter through the existing keyless readiness check.

**Tests** — Verify the request body and terminal event on a local HTTP fixture, reject malformed and failed streams, test cancellation before dispatch and during streaming, and check the loop stops without a desktop effect. Keep cloud credentials and real models out of this protocol test. Roll back via a reviewed revert.
