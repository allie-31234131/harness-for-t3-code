# Contributing

Thanks for helping! Bug reports from real setups are the most valuable contribution right now.

## Reporting
- **Bugs:** open an issue with the output of `doctor --report` (it hides your user name and paths — check before posting).
- **New T3 Code version:** if the harness works (or breaks) on a T3 version not listed in the README's compatibility table, please say so in an issue.
- **Ideas:** use the feature request template, or [Discussions](../../discussions) for open questions.
- **Security problems:** see [SECURITY.md](SECURITY.md) — please do not open a public issue.

## Code
- Zero npm dependencies; Node 22+ ESM. Keep it that way unless there is a strong reason.
- `app/lib/*` holds the logic, `app/bin/harness.mjs` the CLI, `app/mcp/server.mjs` the MCP server, `installer/harness.iss` the wizard.
- Every change to user files must stay inside marked sections or single JSON keys, be backed up first, and be undone by uninstall. See [DESIGN.md](DESIGN.md).
- No network calls at runtime and no telemetry.
- Instruction templates (`app/templates/*`) cost tokens in every chat: keep them short and keep English and Korean in sync.

## Before a pull request
```powershell
node --test tests/                      # must pass
powershell -File installer/build.ps1    # if you touched the installer
node installer/smoke.mjs                # if you touched the installer (clean machine or VM only)
```
CI runs all three on Windows for every pull request.

## Releasing (maintainer)
1. Bump `app/package.json` and add a `CHANGELOG.md` entry (a test checks they match).
2. Push a tag `vX.Y.Z`. The Release workflow builds, tests, checksums and attests the installer and uploads it to a draft release.
3. Write the release notes and publish the draft.
