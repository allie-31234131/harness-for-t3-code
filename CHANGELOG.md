# Changelog

## 0.1.3 — 2027-01-02
- `doctor`: detect the T3 version from backend runtime state, with the desktop last-started version as a fallback.
- Compatibility notes: document source review and isolated headless checks for T3 0.1.17 and 0.1.18 without marking either version as fully tested.

## 0.1.2 — 2026-12-15
- Lead instructions: if a worker errors, hits a limit or stalls, retry once with the next route, then do it yourself or tell the user (no endless waiting on slow models).
- `models.md` template: rows for the same task are listed in order of preference (next row = fallback); speed or limits go in the task text.
- `doctor`: clearer advice on untested T3 versions (switch to Light mode, report on GitHub).
- Releases are now built, smoke-tested and checksummed by GitHub Actions from the tagged source, with a build provenance attestation you can verify.
- One version source (`app/package.json`) for the installer, MCP server and tests.

## 0.1.1 — 2026-12-13 (first public release)
- Windows installer (Inno Setup, per-user, no admin) with Node.js 22+ detection and optional official Node install (winget or checksum-verified MSI).
- Lead / worker instruction sections for Claude, Codex and OpenCode, respecting custom provider homes set in T3.
- Local MCP server registered in T3: `memory_search`, `memory_save`, `handoff`, `harness_usage`.
- Usage modes from T3's own usage data; Claude usage line hook in Full mode.
- Setup finishing by the user's lead AI, started only from a copyable prompt (never forced into chats).
- `doctor` health check (Start menu), redacted `--report`, CLI fallbacks for memory and handoff, `set-thresholds`, `pause`/`resume`.
- Upgrade keeps previous choices; uninstall removes only what was added and never gets stuck.
- Fix from live testing: T3 0.1.16 rewrites MCP entries into `{enabled, transport}` form; both forms are now accepted.
