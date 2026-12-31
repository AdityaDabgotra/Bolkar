# B00 | Bootstrap

**Acceptance** — Establish the intended GitHub repository without overwriting history. A clean checkout must install from a lockfile, run a deterministic task with no key, pass formatting, lint, strict types, unit and integration tests, security checks and a production build. Windows CI must run on pull requests and main. Include the MIT license, security and contribution guidance.

**Design** — Use Node 24 and a single npm package. Keep the model simulation independent of Electron. Render the same deterministic fixture in a sandboxed React window and exercise it from the Node test runner. No desktop access, preload bridge, remote resources or model credentials are needed for this baseline. Treat installation, static analysis and Windows CI as distinct checks.

**Failure and rollback** — Fail closed on navigation, permission requests and malformed fixture input. Keep generated output out of Git. Record unavailable tools and failed checks explicitly. Correct a published change through a reviewed follow-up commit without rewriting history.
