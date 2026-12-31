# B04 | Interruptions

**Acceptance** — Typing while planning cancels the old generation before submission. Pause blocks dispatch. Resume observes again. Stop invalidates the task. Late tool events and pending approvals cannot run.

**Design** — A session owns a generation, an abort controller, a monotonic deadline and a remaining budget. Invalidate synchronously on edits, pause, replacement and stop. Serialize accounting before restarting. Reuse no prior authorization or observation. Pending edits prevent resume until submitted. The panel ties the B03 loop to a synthetic observation, delay and highlight. It never sends desktop input. A native dispatcher remains necessary for later physical actions.

**Tests** — Delay a plan and an authorization, deliver them after cancellation, verify fresh observation and retained budget on resume, and exercise panel edits in Electron. Keep the earlier timer guard tests. Revert by reviewed commit if cancellation regresses.
