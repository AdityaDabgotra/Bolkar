# B07 | Capture scope

**Acceptance** — A visible indicator precedes observation and disappears on release. Only a verified safe region may supply fallback pixels. Stop on obstruction, sensitive focus, indicator loss, cancellation or scope change. Never save frames.

**Design** — A disposable observation session owns a non-activating topmost Windows indicator. Match an approved, trusted static image element in a specific foreground window by its current UIA reference and exact physical bounds. Check the window, focus, blocklist and indicator before and after a bounded capture. Use the target window client device context and a temporary top-down BGRA buffer. Never acquire a desktop-sized bitmap. Reject unsafe or ambiguous regions. Revoke the session on any failed guard and clear memory after the local consumer returns. No renderer or provider can select the approved region.

**Tests** — Compare guard behavior with a recording pixel source and an actual Windows fixture. Check visibility, UIA-only operation, bounds, cancellation and zeroing. Roll back through review and leave live capture disarmed.
