{{en}}
# Finish setup
The installer only made fixed file changes. You finish the parts that need judgment. Tell the user in one line that you are finishing setup (a few minutes, little quota). Go step by step and keep messages short.

Harness command form (replace only the arguments):
PowerShell: `& {{command}} doctor --json`
Bash/cmd: `{{command}} doctor --json`

#. Check: run `doctor --json`. Fix what you can; keep the rest for the report.
#. Review existing instructions: {{files}}. Never edit inside the t3-harness block. Look for real conflicts outside it (other delegation, usage, memory or model rules; a second usage hook). If any, explain them briefly and propose a fix. Edit outside the block only after the user agrees.
#. Ask the user once, in one short message with defaults: a) main work (coding / writing / research / mixed); b) priority (save quota / speed / balanced); c) may paid API use ever happen (default: no). Save each answer with memory_save (kind preference, source setup).
#. Model routing: run `detect --json`. Copy models.template.md to models.md in this folder if missing. Fill one row per kind of task using ready modelIds only and the answers above: subscriptions first, strongest model for hard work, fast or cheap model for small work. Repeat `lint-models` until it passes.
{{tune}}
#. Memory: save a harmless test note with memory_save and find it with memory_search. If either tool is unavailable, ask the user to fully quit T3 Code (including the tray) and reopen it. Meanwhile run `memory save --kind fact --source setup harness-check` and `memory search harness-check`. If that works, report MCP as “pending restart” and continue.
{{trial}}
#. Run `finish --done` after the checks pass.
#. Report in the user's language: what works, what you decided (routes, thresholds), what is pending, and next steps. Keep it short.
{{ko}}
# 설정 마무리
설치기는 정해진 파일 변경만 했습니다. 판단이 필요한 마무리는 당신이 합니다. 사용자에게 설정을 마무리한다고 한 줄로 알리세요(몇 분, 사용량 조금). 한 단계씩 진행하고 메시지는 짧게 쓰세요.

harness 명령 형식(인수만 바꾸세요):
PowerShell: `& {{command}} doctor --json`
Bash/cmd: `{{command}} doctor --json`

#. 점검: `doctor --json`을 실행하세요. 고칠 수 있는 것은 고치고 나머지는 보고에 담으세요.
#. 기존 지침 검토: {{files}}. t3-harness 구간 안은 수정하지 마세요. 구간 밖에 실제 충돌(다른 위임·사용량·메모리·모델 규칙, 두 번째 사용량 훅)이 있는지 보세요. 있으면 짧게 설명하고 해결책을 제안하세요. 구간 밖 수정은 사용자가 동의한 뒤에만 하세요.
#. 사용자에게 짧은 메시지 하나로 기본값과 함께 물어보세요: 가) 주로 하는 일(코딩 / 글쓰기 / 조사 / 섞어서) 나) 우선순위(사용량 절약 / 속도 / 균형) 다) 유료 API를 쓸 일이 있어도 되는지(기본: 아니요). 답마다 memory_save로 저장하세요(kind preference, source setup).
#. 모델 배정: `detect --json`을 실행하세요. 이 폴더에 models.md가 없으면 models.template.md를 복사하세요. 준비된 modelIds만 쓰고 위 답에 맞춰 작업 종류마다 한 줄씩 채우세요. 구독 우선, 어려운 일은 가장 강한 모델, 작은 일은 빠르거나 저렴한 모델입니다. `lint-models`가 통과할 때까지 고치세요.
{{tune}}
#. 메모리: memory_save로 무해한 시험 기록을 저장하고 memory_search로 찾으세요. 도구가 하나라도 없으면 트레이에서도 T3 Code를 완전히 종료하고 다시 열도록 안내하세요. 그동안 `memory save --kind fact --source setup harness-check`와 `memory search harness-check`로 확인하세요. 성공하면 MCP는 “재시작 대기 중”으로 보고하고 계속하세요.
{{trial}}
#. 점검이 끝나면 `finish --done`을 실행하세요.
#. 사용자 언어로 짧게 보고하세요: 작동하는 것, 정한 것(모델 배정, 사용량 기준), 대기 중인 것, 다음 할 일.
