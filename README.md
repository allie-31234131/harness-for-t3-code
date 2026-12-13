## Install on Windows

1. Sign in to at least one supported agent in T3 Code (Claude, Codex or OpenCode).
2. Run `T3Harness-Setup-0.1.1.exe` and choose Korean or English. This release is unsigned. If SmartScreen appears, use **More info → Run anyway** only if you trust the build.
3. Setup checks for Node.js 22 or newer. **Install Node.js** tries winget, then a checksum-verified official Node 22 MSI. Node may ask for administrator approval. If needed, install from [nodejs.org](https://nodejs.org/) and select **Check again**.
4. Choose the app folder and a local data folder outside cloud sync. The defaults are `%LOCALAPPDATA%\Programs\T3Harness` and `%USERPROFILE%\.t3-harness`. Pick a lead, optional workers and a mode. Light includes instructions, memory and handoff. Full adds usage routing and the Claude hook. Review the preview before continuing.
5. Open a **new conversation** in T3 Code for the lead AI’s final check. Run **T3 Harness check** from Start to see diagnostics.

To repair, rerun setup with the same folders. The data folder contains `wizard.ini` with the selected settings. Uninstall from Windows Settings → Apps. Uninstall removes the harness integration and keeps your data.

### Silent installation

Node 22+ and a ready lead must already be available. Running silently accepts the plan. Example for PowerShell with Claude and Codex ready:

```powershell
$setup = '.\T3Harness-Setup-0.1.1.exe'
$options = @('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART',
  "/DIR=`"$env:LOCALAPPDATA\Programs\T3Harness`"", "/DATADIR=`"$env:USERPROFILE\.t3-harness`"",
  "/NODE=`"$((Get-Command node.exe).Source)`"", '/LEAD=claude', '/WORKERS=codex',
  '/MODE=full', '/HLANG=en')
(Start-Process $setup -ArgumentList $options -Wait -PassThru).ExitCode
```

Use comma-separated worker IDs, excluding the lead. Omit `/WORKERS` for none. Modes are `light` and `full`. Harness languages are `ko` and `en`. Exit code 0 means success.

### Build and test

With per-user Inno Setup 6 installed, run `powershell -File installer/build.ps1` from the repo root. The build fetches the latest Node 22 checksums for x64 and ARM64 and writes the installer into `dist/`. On a machine without T3 Harness installed, run `node installer/smoke.mjs` to test isolated profiles and uninstall cleanup.
