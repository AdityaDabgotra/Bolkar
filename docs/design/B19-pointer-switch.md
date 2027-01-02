# B19 | Pointer actions and window switching

**Acceptance** — Scroll a list, drag between two checked endpoints and activate the approved window on another display. Observe the result of each independently. Release the pointer on an interrupted drag. Reject blocked windows, lost focus and stale geometry.

**Design** — Reuse the scoped worker and one-use approval policy. Bind scroll direction and drag destination to the request. Resolve both endpoints before pressing. Use bounded motion, a shared release path for stop and cancellation, and verified foreground switching to an enrolled window. Count effects in disposable Windows targets. Never enable an arbitrary HWND or pointer input channel from the panel.

**Display test** — Inventory the CI desktop. Use distinct OS monitor handles for the cross-display assertion. If a second display must be provisioned, restrict provisioning to an ephemeral GitHub-hosted Windows test machine, using only verified signed components. No changes to the user's display, drivers or trust store. A synthetic geometry test cannot substitute for an OS-level multi-display run.

**Verification and rollback** — Keep all previous checks. Abort the feature on an unverified display or stuck input. Use a reviewed revert. Leave third-party mappings disconnected.
