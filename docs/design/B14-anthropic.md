# B14 | Anthropic Messages

**Acceptance** — Verify authenticated requests, base64 image blocks, streamed tool fragments, usage, throttling and cancellation against a local server. No upstream body or key may reach a failure event.

**Design** — Bind an explicit Anthropic profile to the Messages route through the shared transport. Keep the system instruction separate from user data. Require one sequential stream with matched block indices, one permitted tool and explicit completion. Parse usage without double-counting cumulative output. Fail closed for refusals, truncation, malformed streams or authentication problems. Send no automatic retries.

**Tests** — Use a synthetic key and a disposable endpoint. Inspect the path, headers and body, validate partial JSON, exercise error frames and rate limiting, and observe the socket closing on abort. Re-run every provider suite and Windows check. A reviewed revert can remove the adapter without touching stored credentials.
