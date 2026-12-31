# B01 | Model contract

**Acceptance** — A mock streams text, image requests, fragmented tools, usage, delays and errors through one typed interface. Abort ends the request. Malformed or multi-action responses produce no proposal.

**Design** — Define an async provider interface with typed text and image input, capability flags and an AbortSignal. Validate requests before dispatch. Keep all response state private until an explicit finish and end of stream. Restrict this milestone to highlighting a current target. No desktop action can be dispatched. A native tool and strict JSON share a validator. Keep the original demo fixture as a separate presentation test.

**Bounds** — Reject unsupported modalities, unknown targets, excess fragments or text, invalid token counts and stale output. The connector owns transport cancellation. The mock races its waits against abort and releases listeners in either case. Never log prompts, pixels or provider error text.

**Verification and rollback** — Test successful and malformed transcripts, tool interleaving, late events, typed failure, cancellation and image support. Exercise a streamed request through the collector as an integration test. Revert with a reviewed commit if a regression is found.
