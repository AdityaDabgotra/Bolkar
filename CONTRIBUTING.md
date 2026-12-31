# Contributing

Start from current main and use one feature branch per backlog entry. Include acceptance criteria, a short design note, negative cases, test evidence and documentation. Follow the [definition of done](Bolkar-Plan.md#5-definition-of-done).

Run the full verification suite on Windows with Node 24. Scan the Git history with Gitleaks. Verify the PR head in Actions. Report lower-severity findings and fix all high and critical findings before merge. Never weaken a check to obtain a passing build. Keep user data and credentials out of commits, fixtures, logs and issues.
