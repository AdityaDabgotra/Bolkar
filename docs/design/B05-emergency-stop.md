# B05 | Independent stop helper

**Acceptance** — Register the emergency hotkey on a dedicated Windows thread outside the renderer and planner. Block new dispatch after stop, release fixture input within 250 ms and revoke fixture capture and mic leases within one second. A collision, unresponsive client or lost helper must leave the task disarmed.

**Design** — A .NET console executable owns a Win32 message loop and short-lived activity lease. Electron launches one fixed helper with no shell. Inherited pipes carry a single heartbeat byte and bounded status tokens only. No unauthenticated network listener. An expired lease, missing EOF owner or conflicting hotkey closes the gate. A stop never rearms without an explicit restart. Send only stop notifications to the sandbox. No input injection, screen or mic APIs are needed here.

**Testing** — Exercise the actual Windows registration and message queue with an isolated test thread. Use test-only held input and capture leases, frozen clients and collision cases. Exercise loss of the helper from Electron. Record Windows runner latency separately from eventual real-device timing. Keep the production code unable to arm desktop actions until a real dispatcher has its own checks. Roll back via a reviewed change that keeps dispatch off.
