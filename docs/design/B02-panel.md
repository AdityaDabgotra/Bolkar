# B02 | Desktop panel

**Acceptance** — A configurable shortcut toggles the always-on-top panel. Keyboard-only users submit text, inspect ordered events, choose mode, pause and stop a simulation. Navigation, remote content and unauthorized IPC must fail.

**Design** — Register an allowlisted shortcut in Electron main, selectable at launch. Close or minimize remains available on conflicts. Deny remote and arbitrary file loads. Expose no IPC or preload capability. All task input stays in the sandboxed renderer. A pure reducer drives the fixture, with generation and step guards on timer callbacks. Label ACT as a simulation and do not dispatch input or observe the desktop.

**Verification** — Test state transitions, ordered logs, invalid input, shortcut validation and stale timer rejection. Exercise a real Electron window through a separate Windows test entry. Keep the harness out of the production build. Revert by reviewed commit if behavior regresses.
