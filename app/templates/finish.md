{{en}}
# Finish setup
For every harness command use this form, replacing only the arguments.
PowerShell: `& {{command}} doctor --json`
Bash/cmd: `{{command}} doctor --json`
1. Run harness doctor --json. Fix or report every failure.
2. Run harness detect --json. Copy models.template.md to models.md here if missing. Fill the table with ready modelIds only, subscriptions first. Get consent before any paid use. Repeat harness lint-models until it passes.
3. Save a harmless test note with memory_save and retrieve it with memory_search. If either tool is unavailable, ask the user to fully quit T3 Code (including the tray) and reopen it. Meanwhile run `harness memory save --kind fact --source setup harness-check` and `harness memory search harness-check`. If verified, report MCP as “pending restart” and continue.
{{trial}}
5. Run harness finish --done after checks pass.
6. In the user's language, report what works, what failed and next steps.
{{ko}}
# 설정 마무리
모든 harness 명령은 아래 형식에서 인수만 바꿔 실행하세요.
PowerShell: `& {{command}} doctor --json`
Bash/cmd: `{{command}} doctor --json`
1. harness doctor --json 실행 후 각 실패를 해결하거나 보고하세요.
2. harness detect --json 실행 후 이 폴더에 models.md가 없으면 models.template.md를 복사하세요. 준비된 modelIds만 구독 우선으로 표에 채우세요. 유료 사용 전 동의를 받으세요. harness lint-models가 통과할 때까지 수정하세요.
3. memory_save로 무해한 시험 기록을 저장하고 memory_search로 찾으세요. 도구가 하나라도 없으면 트레이에서도 T3 Code를 완전히 종료하고 다시 열도록 안내하세요. 그동안 `harness memory save --kind fact --source setup harness-check`와 `harness memory search harness-check`로 검증하세요. 성공하면 MCP는 “재시작 대기 중”으로 보고하고 계속하세요.
{{trial}}
5. 검증이 끝나면 harness finish --done 을 실행하세요.
6. 사용자 언어로 작동하는 부분, 실패한 부분과 다음 조치를 알려 주세요.
