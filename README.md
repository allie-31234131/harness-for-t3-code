# Harness for T3 Code (unofficial)

[![CI](https://github.com/allie-31234131/harness-for-t3-code/actions/workflows/ci.yml/badge.svg)](https://github.com/allie-31234131/harness-for-t3-code/actions/workflows/ci.yml) [![Release](https://img.shields.io/github/v/release/allie-31234131/harness-for-t3-code)](https://github.com/allie-31234131/harness-for-t3-code/releases/latest) ![Windows](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-blue) [![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

**One Windows installer that turns the AI agents you already use in [T3 Code](https://t3.codes) — Claude, Codex and OpenCode — into a team:** a lead that delegates, workers that report back, a shared memory they all read, and delegation that respects your remaining subscription usage.

> Unofficial community project. Not affiliated with or endorsed by T3 Code, Anthropic, OpenAI or OpenCode.
> 한국어 설명은 [아래](#한국어-안내)에 있습니다.

---

## Why

If you run several agents in T3 Code, each one starts every chat alone:

- each agent has its **own instruction file** and no idea the others exist;
- what one agent learned (a fix, a decision, your preferences) is **not visible to the others**;
- nobody watches the **5-hour / weekly limits**, so the expensive agent burns its quota on small jobs while another subscription sits idle.

T3 Code already lets one agent delegate to another. This harness adds the **policy and the data** that make that delegation useful.

## What it does

| Feature | What you get |
|---|---|
| **Roles** | A short *lead* section in your lead agent's global instructions and *worker* sections for the others: do small jobs yourself, delegate big ones with a clear brief, always verify a worker's result, never use paid API billing without asking. |
| **Shared memory** | A local MCP server (registered once in T3) gives every agent the same 4 tools: `memory_search`, `memory_save`, `handoff` (per-project status so another agent or a new session can continue) and `harness_usage`. |
| **Usage-aware delegation** (*Full* mode) | Reads the usage numbers T3 already collects and turns them into simple modes — lead: `normal / conserve / critical`, workers: `available / hard-only / exhausted / untracked`. Claude also gets a one-line usage summary on every message (a Claude Code hook). |
| **Model routing** | Your lead AI writes `models.md` (which model for which kind of task) from the models your T3 actually offers, after asking you three short questions. Nothing is guessed by us. |
| **Safe by design** | Only marked sections and single JSON keys are edited, every changed file is backed up first, and uninstall removes exactly what was added. |

Installer and AI split the work: **the installer does only fixed, reversible file changes; your lead AI does the parts that need judgment** (reviewing your existing instructions for conflicts, choosing models, tuning thresholds) — and only when you ask it to.

## Requirements

- Windows 10 or 11 (x64 or ARM64)
- T3 Code, started at least once, with at least one of **Claude, Codex or OpenCode** signed in (tested with T3 Code 0.1.16)
- Node.js 22 or newer — if missing, the installer offers to install the official build for you (winget, or the checksum-verified MSI from nodejs.org)

## Install

1. Download the latest **`T3Harness-Setup-x.y.z.exe`** from [Releases](../../releases/latest).
2. Run it. The installer is **not code-signed yet**, so Windows SmartScreen may warn you: choose **More info → Run anyway** if you trust this release. See [Verify the download](#verify-the-download).
3. Follow the wizard:
   - **Node.js** — found automatically, or installed in its own window.
   - **Folders** — app: `%LOCALAPPDATA%\Programs\T3Harness`; data: `%USERPROFILE%\.t3-harness` (keep the data folder out of OneDrive/Dropbox).
   - **Agents** — pick one **lead** and any **workers**. Each agent shows its plan and status (ready, sign-in needed, turned off in T3, …). Paid API accounts are marked and will always ask first.
   - **Mode** — *Full (recommended)*: everything. *Light*: roles, memory and handoff only, no usage routing or hook.
   - **Review changes** — every file that will be created or edited is listed before anything happens.
4. **Finish with your lead AI.** Fully quit T3 Code (including the tray icon) and start it again. When you are ready — not necessarily right away — open a new chat with your lead and paste the sentence shown on the last page (there is a **Copy** button):

   ```
   Finish the T3 Harness setup: read C:\Users\<you>\.t3-harness\FINISH.md and follow it step by step.
   ```

   The lead runs the checks, looks for conflicts with your existing instructions (it asks before touching anything outside the harness section), asks you three short questions (main kind of work, save quota vs speed, paid use allowed?), writes `models.md`, tests memory and one tiny delegation, and reports back. Until you paste it, nothing interrupts your normal chats; the Start-menu item **T3 Harness check** shows the sentence again.

## Updating

Download the newer setup and run it. Your lead, workers, mode and data are kept; only the harness sections are refreshed. To hear about new versions, click **Watch → Custom → Releases** at the top of this page.

## When limits fill up

In *Full* mode the lead checks usage before handing out work (defaults, percent of the 5-hour or weekly limit used; change them with `set-thresholds`):

| Step | When | What happens |
|---|---|---|
| 1 | worker below 80% | worker takes implementation work as usual |
| 2 | worker 80–95% (*hard-only*) | its remaining quota is kept for hard work; simple tasks go to the next route in `models.md` (for example a free model) |
| 3 | a route errors, hits a limit or stalls | the lead retries once with the next route for that task |
| 4 | worker above 95% (*exhausted*) or every route fails | the lead does the job itself — unless the lead itself is low (*critical*, 75%), then it only finishes the current work and tells you |

Paid API accounts are never part of this chain unless you allowed them.

## Everyday use

Just work as usual with your lead. It handles small tasks itself, delegates larger ones to workers through T3, checks their results, and saves reusable lessons to the shared memory. In *Full* mode it slows down or shifts work to other agents as your limits fill up.

## What changes on your PC

| File | Change |
|---|---|
| `~/.t3/userdata/settings.json` | adds one MCP server entry, `t3-harness` |
| `~/.claude/CLAUDE.md` · `~/.codex/AGENTS.md` · `~/.config/opencode/AGENTS.md` | adds one section between `<!-- t3-harness:begin … -->` and `<!-- t3-harness:end … -->` (only for the agents you selected; custom homes set in T3 are respected) |
| `~/.claude/settings.json` | *Full mode with Claude only:* one `UserPromptSubmit` hook marked `--t3h` |
| `%USERPROFILE%\.t3-harness\` | config, `models.md`, memory (`memory/entries.jsonl`), handoffs (`projects/*/STATUS.md`), backups, change log (`manifest.json`) |

Your own text in those files is never rewritten. Existing hooks and MCP servers are left alone.

## Privacy and safety

- **No network at runtime, no telemetry.** The only download ever made is Node.js, by the installer, if you ask for it.
- Reads T3's local provider status (installed / signed in / plan name / usage %). It **never reads or stores your email, workspace IDs or API keys.**
- Memory refuses text that looks like a secret (private keys, `sk-…`, `ghp_…`, JWTs, `password=` …) and strips email addresses. Stored notes are handed to agents as *data, not instructions*.
- Paid API accounts are never used without your explicit consent.
- The harness never runs benchmarks or extra AI calls on its own; the finishing check uses a little quota and tells you first.

## Commands

The installer stores everything you need; these are for you or your AI. Replace `harness` with
`& "<node.exe>" "%LOCALAPPDATA%\Programs\T3Harness\app\bin\harness.mjs"` in PowerShell (no `&` in cmd or bash).

| Command | Purpose |
|---|---|
| `doctor` / `doctor --json` / `doctor --report` | health check; `--report` hides your user name and paths for sharing in an issue |
| `usage --line` / `usage --json` | current usage modes |
| `memory search <words>` · `memory save --kind lesson --source me <text>` | shared memory without MCP |
| `handoff read <project>` · `handoff write <project> --file status.md` | project status |
| `lint-models` | checks `models.md` against the models T3 really offers |
| `set-thresholds --lead-conserve 60 --lead-critical 85 …` | tune when modes switch (percent used) |
| `pause` / `resume` | temporarily remove / restore all harness sections, hook and MCP entry |
| `finish --done` | marks setup finished |

## Uninstall

Windows **Settings → Apps → T3 Harness → Uninstall**. It removes exactly the sections, hook and MCP entry it added and asks whether to delete the harness data too (default: keep). If automatic removal ever fails (for example Node was uninstalled first), it shows what to remove by hand and still lets you finish uninstalling.

## Troubleshooting

| Symptom | Fix |
|---|---|
| The lead says `memory_save` / `memory_search` are missing | Fully quit T3 Code (tray too) and reopen it; new MCP servers load on start. |
| An agent is greyed out in the wizard | Sign in to it in T3 Code (or turn it on), then press **Check again**. |
| `doctor` shows `fail` | Run the Start-menu **T3 Harness check**; each line has a plain-language fix. Repair by running the installer again — your choices are kept. |
| Something else | Open an [issue](../../issues) with the output of `doctor --report`. |

## Known limitations

- Windows only. Supported agents: Claude, Codex, OpenCode (other T3 providers are ignored for now).
- T3's provider cache is an internal, undocumented format; a T3 update can change it. `doctor` warns when your T3 version has not been tested. If agents or usage then look wrong, run the setup again and choose **Light** mode (roles, memory and handoff keep working), and open an issue.

| T3 Code version | Status |
|---|---|
| 0.1.16 | tested (detection, MCP tools, delegation, finishing) |
| 0.1.17 | source-reviewed; 19/19 tests passed; not live-tested with the harness |
| 0.1.18 | source-reviewed and isolated headless checks passed (version/settings detection, MCP registration and tools, T3 settings rewrite); signed-in providers, live quota, delegation, finishing and desktop app not tested |
- Per machine: install separately on each PC.
- Not code-signed yet.

## Silent install

```powershell
$options = @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART',
  "/DIR=`"$env:LOCALAPPDATA\Programs\T3Harness`"", "/DATADIR=`"$env:USERPROFILE\.t3-harness`"",
  "/NODE=`"$((Get-Command node.exe).Source)`"", '/LEAD=claude', '/WORKERS=codex', '/MODE=full', '/HLANG=en')
(Start-Process .\T3Harness-Setup-x.y.z.exe -ArgumentList $options -Wait -PassThru).ExitCode
```

Node 22+ and a ready lead must already exist. Omitted `/LEAD`, `/WORKERS`, `/MODE` reuse the previous install's choices. Exit code 0 means success.

## Verify the download

Every release is built from the tagged source by [GitHub Actions](../../actions/workflows/release.yml), tested with a silent install / upgrade / uninstall, and published with `SHA256SUMS.txt`. Either check:

```powershell
(Get-FileHash .\T3Harness-Setup-x.y.z.exe).Hash   # compare with SHA256SUMS.txt
gh attestation verify .\T3Harness-Setup-x.y.z.exe --repo allie-31234131/harness-for-t3-code   # proves it was built by this repo's workflow
```

## Build and test

Zero npm dependencies. With Node 22+ and [Inno Setup 6](https://jrsoftware.org/isinfo.php) (or set `$env:ISCC`):

```powershell
node --test tests/                      # unit + integration tests on fake user profiles
powershell -File installer/build.ps1    # pins the latest Node 22 MSI checksums, writes dist/
node installer/smoke.mjs                # silent install / upgrade / uninstall on isolated profiles
```

Design notes and the full problem/countermeasure list: [DESIGN.md](DESIGN.md). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)

---

## 한국어 안내

**T3 Code에서 이미 쓰고 있는 Claude, Codex, OpenCode를 한 팀으로 묶어 주는 Windows 설치 프로그램입니다.** 비공식 커뮤니티 프로젝트이며 T3 Code, Anthropic, OpenAI, OpenCode와 관계가 없습니다.

**무엇을 해 주나요**
- **역할**: 리드 AI는 작은 일은 직접 하고, 큰 일은 작업자 AI에게 맡긴 뒤 결과를 확인합니다. 유료 API는 반드시 먼저 묻습니다.
- **공유 메모리**: 모든 AI가 같은 기록장(교훈, 결정, 선호)과 프로젝트 인수인계를 씁니다.
- **사용량에 맞춘 배정** (전체 모드): T3가 이미 모으는 5시간/주간 사용량을 보고, 한도가 차면 아끼거나 다른 AI에게 넘깁니다.
- **모델 배정**: 리드 AI가 사용자에게 세 가지를 짧게 묻고, 실제로 쓸 수 있는 모델로 `models.md`를 만듭니다.
- **안전**: 표시된 구간과 항목 하나씩만 고치고, 고치기 전에 백업하며, 제거하면 추가한 것만 정확히 지웁니다.

**설치**
1. [Releases](../../releases/latest)에서 최신 `T3Harness-Setup-x.y.z.exe`를 받아 실행합니다. 아직 코드 서명이 없어서 Windows 경고가 뜨면 **추가 정보 → 실행**을 누르세요.
2. 화면을 따라 Node.js 확인(없으면 자동 설치), 폴더, 리드와 작업자, 모드를 고르고 바뀔 파일 목록을 확인합니다.
3. T3 Code를 트레이까지 완전히 종료했다가 다시 실행합니다. 원할 때 리드 AI와 새 대화를 열고, 마지막 화면의 **문장 복사** 버튼으로 복사한 문장을 붙여 넣으면 AI가 마무리 설정을 합니다. 붙여 넣기 전까지는 평소 대화를 방해하지 않습니다.

**업데이트**: 새 설치 파일을 받아 실행하면 됩니다. 고른 설정과 데이터는 그대로 유지됩니다. 새 버전 알림을 받으려면 이 페이지 위쪽 **Watch → Custom → Releases**를 누르세요.

**한도가 찰 때** (전체 모드, 기본값): 작업자 사용량 80% 미만이면 평소대로 맡기고, 80~95%면 어려운 일에만 쓰고 쉬운 일은 `models.md`의 다음 경로(예: 무료 모델)로 넘깁니다. 경로가 오류나 한도에 걸리면 다음 경로로 한 번 다시 맡기고, 95%를 넘거나 모두 실패하면 리드가 직접 합니다. 리드 자신도 75%를 넘으면 하던 일만 마치고 상황을 알려 줍니다. 기준은 `set-thresholds`로 바꿀 수 있습니다.

**제거**: 설정 → 앱 → T3 Harness → 제거. 추가한 것만 지우고, 하네스 데이터는 지울지 물어봅니다(기본은 보관).

**개인정보**: 실행 중에는 인터넷을 쓰지 않고, 이메일·API 키를 읽거나 저장하지 않습니다.

문제가 생기면 `doctor --report` 결과(사용자 이름이 가려져 있습니다)와 함께 [이슈](../../issues)를 남겨 주세요.
