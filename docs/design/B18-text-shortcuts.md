# B18 | Text and keyboard shortcuts

**Acceptance** — Enter Unicode into a reviewed, focused, non-secret edit and execute only permitted combinations. Reject password and terminal entry, stale focus and arbitrary shortcuts. Prove modifier release on interruption.

**Design** — Extend the native worker's approved-control mapping. Require a fresh edit role, confirmed non-password metadata, current keyboard focus, matching scope and bound action, and a live stop gate. Use UIA ValuePattern on that element without clipboard or generic keystroke fallback. Restrict keystrokes to fixed selection and navigation combinations on the same verified editor. Submit balanced key batches and release any partially submitted keys without resuming the command. Never expose raw keys to the renderer.

**Tests** — Use the existing isolated Windows child to compare synthetic Unicode content and selection. Count effects after focus loss, cancellation, terminal denial and a password control replacing the editor. Simulate partial submission and verify cleanup. Keep the earlier click, approval and heartbeat tests. Roll back through review if any unsafe input occurs.
