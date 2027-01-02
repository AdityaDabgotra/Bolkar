# B17 | Verified invocation and click

**Acceptance** — Prefer InvokePattern on a reviewed UIA button. Exercise a verified click on an image without that pattern in a separate Windows fixture. Independently count one effect per request. Reject stale geometry, focus loss, a stopped gate, self-targets and blocked apps.

**Design** — Use a trusted local control mapping owned by the fixture adapter. Re-resolve each opaque reference against fresh scoped UIA metadata, process identity, foreground, layout and hit test. Ask the B16 gate for exactly one known navigation effect. Recheck the native lease before dispatch. A failed invocation never falls through to a click. Only a reviewed image without an invocation pattern may use the pointer path. The production panel remains disconnected from arbitrary applications.

**Tests** — Start a disposable WPF child process by fixed executable and mode without a shell. Use its own counters, no real transactions, and run only when explicitly testing Windows input. Keep UIA, password, scope, approval and freeze regressions enabled. Review every new native call. Roll back via PR and retain GUIDE if any target check fails.
