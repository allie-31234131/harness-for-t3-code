import path from 'node:path'
import {readText,UserError} from './fsx.mjs'
import {root,providerHomes} from './paths.mjs'
import {providers} from './detect.mjs'

export function render(name,c) {
  const ko=c.lang==='ko', choose=(en,kr)=>ko?kr:en
  const file=path.join(root,'app','templates',name+'.md')
  const template=readText(file).text.split('{{'+c.lang+'}}')[1]?.split('{{ko}}')[0]
  if (!template) throw new UserError('Missing template: '+file)
  const models=path.join(c.dataDir,'models.md')
  const {homes}=providerHomes()
  const files=[c.lead,...c.workers].map(id=>path.join(homes[id],id==='claude'?'CLAUDE.md':'AGENTS.md')).join(', ')
  const fields={
    files,
    tune:c.mode==='full'?choose(
      '#. Usage thresholds. Defaults: lead conserve 50 / critical 75, workers hard-only 80 / exhausted 95 (percent used). If the user prefers speed or has a large plan, raise them; if saving quota, lower them. Apply with `set-thresholds --lead-conserve N --lead-critical N --worker-hard-only N --worker-exhausted N` (only the flags you change).',
      '#. 사용량 기준. 기본값은 리드 conserve 50 / critical 75, 작업자 hard-only 80 / exhausted 95(사용 %)입니다. 속도를 원하거나 큰 요금제면 올리고, 아끼기를 원하면 내리세요. `set-thresholds --lead-conserve N --lead-critical N --worker-hard-only N --worker-exhausted N`으로 바꿀 값만 적용하세요.'):'',
    lead:c.lead,
    command:'"'+c.nodePath+'" "'+path.join(c.appDir,'app','bin','harness.mjs')+'"',
    workers:c.workers.length?choose(
      'Before delegating substantial work via T3 to '+c.workers.join(', ')+', read '+models+' (if missing, choose by task difficulty). Brief with goal, scope, constraints and verification. Always verify worker results. If a worker errors, hits a limit or stalls, do not keep waiting: retry once with the next route for that task, then do it yourself or tell the user.',
      'T3로 '+c.workers.join(', ')+'에 큰 작업을 위임하기 전에 '+models+' 파일을 읽으세요(없으면 작업 난이도로 판단). 목표, 범위, 제약, 검증 방법을 전달하고 결과를 직접 확인하세요. 작업자가 오류나 한도에 걸리거나 멈추면 계속 기다리지 말고 그 작업의 다음 경로로 한 번 다시 맡긴 뒤, 그래도 안 되면 직접 하거나 사용자에게 알리세요.'):'',
    usage:c.mode==='full'?(c.lead==='claude'?choose('The [usage] line on each message gives modes; call harness_usage only if it is missing. ',
      '각 메시지의 [usage] 줄에 모드가 나옵니다. 없을 때만 harness_usage를 호출하세요. '):
      choose('Check harness_usage before delegating. ','위임 전에 harness_usage를 확인하세요. '))+choose(
      'Lead normal: proceed, conserve: delegate implementation to available workers, critical: finish current work only. Workers available: normal use, hard-only: difficult tasks only, exhausted: skip, untracked: usable (no quota data; switch on errors). Unknown: conserve. Paid-ask: obtain consent first.',
      '리더 normal은 정상 진행, conserve는 가능한 작업자에게 구현 위임, critical은 현재 일만 마무리하세요. 작업자 available은 정상 사용, hard-only는 어려운 일만, exhausted는 제외, untracked는 사용 가능(사용량 정보 없음, 오류 나면 교체)하세요. unknown은 절약하고 paid-ask는 먼저 동의를 받으세요.'):'',
    trial:c.workers.length?choose('#. Tell the user this uses a little quota, then delegate “Reply OK” via T3 to one approved worker.',
      '#. 사용량이 조금 든다고 먼저 알리고 T3로 허용된 작업자 한 명에게 “OK라고 답하세요”를 위임하세요.'):''
  }
  let step=0
  const body=template.replace(/\{\{(\w+)\}\}/g,(_,key)=>fields[key]).split('\n')
    .filter(l=>l.trim()!=='#.').map(l=>l.startsWith('#. ')?++step+'. '+l.slice(3):l).join('\n').replace(/\n{3,}/g,'\n\n').trim()
  if (body.length>5900) throw new UserError('Instructions too long')
  return body+'\n'
}
// The only way setup finishing starts: the user pastes this into a new lead chat (never forced on other work).
export function finishPrompt(c) {
  const file=path.join(c.dataDir,'FINISH.md')
  return c.lang==='ko'?'하네스 설정을 마무리해줘. '+file+' 안내서를 읽고 순서대로 진행해줘.':
    'Finish the T3 Harness setup: read '+file+' and follow it step by step.'
}
export function lintModels(dir,agents=providers()) {
  const lines=readText(path.join(dir,'models.md')).text.split(/\r?\n/).map(s=>s.trim())
  const i=lines.findIndex(s=>/^\|\s*(Provider|제공자)\s*\|\s*(Model|모델)\s*\|\s*(Task|작업)\s*\|$/i.test(s))
  if (i<0 || !/^\|(?:\s*:?-{3,}:?\s*\|){3}$/.test(lines[i+1]) || !lines[i+2]?.startsWith('|'))
    throw new UserError('Fill models.md using models.template.md with at least one route.')
  // Only the table is checked; notes after it are allowed.
  const errors=[]
  for (let n=i+2;n<lines.length && lines[n].startsWith('|');n++) {
    const cells=lines[n].split('|').map(s=>s.trim())
    const [,id,model,task]=cells
    const agent=Object.hasOwn(agents,id)?agents[id]:null
    const reason=cells.length!==5 || cells[4] || !task?'expected | provider | model | task |':
      !agent?'unknown provider':!agent.ready?'provider not ready':!agent.modelIds.includes(model)?'model not offered':''
    if (reason) errors.push('models.md row '+(n+1)+' '+lines[n]+' '+reason+
      (agent?.modelIds?.length?' (valid models: '+agent.modelIds.slice(0,15).join(', ')+')':''))
  }
  if (errors.length) throw new UserError(errors.join('\n'))
}
