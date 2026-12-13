# Changelog

## 0.1.1 — 2026-12-13 (first public release)
- Windows installer (Inno Setup, per-user, no admin) with Node.js 22+ detection and optional official Node install (winget or checksum-verified MSI).
- Lead / worker instruction sections for Claude, Codex and OpenCode, respecting custom provider homes set in T3.
- Local MCP server registered in T3: `memory_search`, `memory_save`, `handoff`, `harness_usage`.
- Usage modes from T3's own usage data; Claude usage line hook in Full mode.
- Setup finishing by the user's lead AI, started only from a copyable prompt (never forced into chats).
- `doctor` health check (Start menu), redacted `--report`, CLI fallbacks for memory and handoff, `set-thresholds`, `pause`/`resume`.
- Upgrade keeps previous choices; uninstall removes only what was added and never gets stuck.
- Fix from live testing: T3 0.1.16 rewrites MCP entries into `{enabled, transport}` form; both forms are now accepted.
