# B10 | Provider settings

**Acceptance** — Persist endpoint, model, capabilities and rates apart from keychain data. Exercise add, rotation and removal with random test material. Keep all keys out of renderer state, files, events and logs. Reject unsafe endpoints, redirects and cross-origin credential reuse. Observe network destinations during a local-only request.

**Design** — A strict profile parser rebuilds a fresh public settings object on every load. Store the profile under the user's Bolkar configuration directory. Bind a generic Windows credential to the normalized endpoint and protocol. An isolated Windows helper accepts bounded pipe frames, uses an independent native input dialog for setup and returns material only on a dedicated parent pipe. The panel has no key management or network IPC. Allow only numeric loopback for local connections after canonicalization. Require explicit remote selection and TLS for cloud. The provider connection port rejects redirects and does not read environment proxy settings.

**Checks** — Exercise malformed profiles and malicious URLs, config round-trip, native vault lifecycle, fixed process invocation and a monitored loopback server. Check log and file canaries. No user key, external inference or account is required. Roll back through a reviewed revert. Keep any user-created credentials intact.
