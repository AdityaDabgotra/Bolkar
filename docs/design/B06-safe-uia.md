# B06 | Safe UI Automation

**Acceptance** — Enumerate a bounded UIA tree for a permitted window. Give current controls stable references. Blocked processes, password controls, inaccessible safety metadata and secure desktops produce no content reads or input. Blocklist changes invalidate active observations.

**Design** — Isolate the Windows reader from the stop gate. Request only process ID, role, geometry, visibility, runtime identity and password metadata. Never request text, names, values, screenshots or input. Only walk an explicitly permitted foreground window on the normal input desktop. Bound traversal depth, node count and time. Revalidate the scope and blocklist generation before publishing. On any uncertainty return no targets. Reuse opaque identifiers for the same runtime identity within the current permitted scope only.

**Tests** — Run against a dedicated Windows fixture, with synthetic metadata tests for missing properties, password fields, revocation and bounds. The app cannot request live observations until an indicator is connected. No shell, provider, OCR or arbitrary UI access is added. Roll back through a reviewed commit.
