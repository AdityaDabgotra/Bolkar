# B03 | Bounded task loop

**Acceptance** — Complete two verified steps with one action in flight. Failed verification must not report success. Enforce step, wall time, token and cost limits independently before each new request.

**Design** — Inject observer, planner, authorization, action and verification ports. A task owns its cancellation scope. Before planning reserve a conservative per-request token and cost ceiling, expressed as safe integers in tokens and micro-units of account currency. Reconcile trusted actual usage when available. Unknown charges keep the reservation. The planner returns a typed highlight proposal and cannot set action permissions. Perform fresh observation for verification and reuse that snapshot for the next plan. A failed, timed-out or uncertain action stops the task with no retry.

**Tests and rollback** — Use an injected monotonic clock, a hanging planner, delayed actions and an integration fixture backed by the scripted provider. No real OS dispatch. If the budget boundary regresses, revert through a reviewed change.
