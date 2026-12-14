import fs from 'node:fs'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {isDeepStrictEqual as equal} from 'node:util'
import {randomUUID} from 'node:crypto'
import {cloud,dataHome,home,providerHomes,t3Paths} from './paths.mjs'
import {readText,atomicWrite} from './fsx.mjs'
import {parseObject} from './jsonedit.mjs'
import {detect} from './detect.mjs'
import {hasBlock} from './blocks.mjs'
import {loadConfig,mcpEntry,sameLaunch,hook,targets} from './plan.mjs'
import {usage} from './usage.mjs'
import {readMemory} from './memory.mjs'
import {lintModels,finishPrompt} from './instructions.mjs'

// Add a version only after a live install + finish test on it.
const verifiedVersions=new Set(['0.1.16']) // live-tested 2026-12-13 (test account: detection, MCP tools, delegation)

function probe({command,args}) {
  const input=['initialize','notifications/initialized','tools/list'].map((method,i)=>
    JSON.stringify({jsonrpc:'2.0',method,id:i===1?undefined:i+1,params:{protocolVersion:'2025-03-26'}})).join('\n')+'\n'
  const r=spawnSync(command,args,{input,encoding:'utf8',windowsHide:true,timeout:3000})
  if (r.status!==0) return false
  const replies=r.stdout.trim().split(/\r?\n/).map(s=>JSON.parse(s))
  const names=replies.find(x=>x.id===3)?.result.tools.map(t=>t.name)
  return !!replies.find(x=>x.id===1)?.result.capabilities &&
    equal(names?.sort(),['handoff','harness_usage','memory_save','memory_search'])
}
export function redact(text,dir=home,user=process.env.USERNAME) {
  const escape=s=>s.replace(/[.*+?^{}$()|[\]\\]/g,'\\$&')
  text=text.replace(/[^\s@<>]+@[^\s@<>]+/gu,'[email]')
  if (dir) text=text.replace(new RegExp(dir.split(/[\\/]/).map(escape).join('[\\\\/]'),'gi'),'~')
  return user && user.length>=3?text.replace(new RegExp(escape(user),'gi'),'<user>'):text
}
export function doctor() {
  const checks=[]
  let c
  function check(name,test,en,ko,warn=false) {
    let ok=false
    try { ok=!!test() } catch {}
    checks.push({name,status:ok?'ok':warn?'warn':'fail',fix:ok?'':c?.lang==='ko'?ko:en})
  }
  check('config',()=>c=loadConfig(),'Repair config.json or reinstall.','config.json을 복구하거나 다시 설치하세요.')
  if (!c) return checks
  const dir=dataHome(), app=path.join(c.appDir,'app')
  check('node',()=>{
    const r=spawnSync(c.nodePath,['--version'],{timeout:3000,encoding:'utf8',windowsHide:true})
    return r.status===0 && parseInt(r.stdout.slice(1))>=22
  },'Install Node 22+ and check nodePath.','Node 22 이상을 설치하고 nodePath를 확인하세요.')
  check('app',()=>['package.json','bin/harness.mjs','mcp/server.mjs',
    ...['blocks','detect','doctor','fsx','instructions','jsonedit','memory','paths','plan','usage'].map(n=>'lib/'+n+'.mjs'),
    ...['lead','worker-implement','worker-research','finish','models.template'].map(n=>'templates/'+n+'.md')]
    .every(s=>fs.existsSync(path.join(app,s))),'Reinstall missing app files.','누락된 앱 파일을 다시 설치하세요.')
  const {settings}=t3Paths()
  for (const {id,source} of providerHomes().warnings)
    checks.push({name:id+' home from '+source+' not usable: expected an absolute Windows path',status:'warn',
      fix:c.lang==='ko'?'Windows 절대 경로가 필요해 기본 폴더를 사용합니다.':'Using default.'})
  const {t3,agents}=detect(dir)
  check('T3',()=>t3.found,'Start T3 and sign in.','T3를 실행하고 로그인하세요.')
  check('T3 '+(t3.version||'?'),()=>verifiedVersions.has(t3.version),'Not yet tested with this T3 version. If agents or usage look wrong, run setup again with Light mode and report it on GitHub.','아직 테스트하지 않은 T3 버전입니다. 에이전트나 사용량이 이상하면 설치를 다시 실행해 Light 모드를 고르고 GitHub에 알려 주세요.',true)
  check('settings',()=>fs.existsSync(settings) && parseObject(settings),'Repair T3 settings.json.','T3 settings.json을 복구하세요.')
  const entry=mcpEntry(c)
  if (!c.paused) {
    const current=(()=>{try{return parseObject(settings).mcpServers?.['t3-harness']}catch{}})()
    if (current?.enabled===false) check('MCP enabled',()=>false,'Turn on t3-harness in T3 MCP settings.','T3 MCP 설정에서 t3-harness를 켜세요.')
    check('MCP',()=>sameLaunch(current,entry) &&
      [entry.command,entry.args[0],dir].every(f=>fs.existsSync(f)),'Reinstall the T3 MCP entry.','T3 MCP 항목을 다시 설치하세요.')
    check('MCP tools',()=>probe(entry),'Check Node and MCP server startup.','Node와 MCP 서버 실행을 확인하세요.')
    for (const item of targets(c)) {
      if (item.action==='block') check(item.id+' block',()=>hasBlock(readText(item.file).text,item.id),
        'Reinstall instructions.','지침을 다시 설치하세요.')
      if (item.action==='hook') check('Claude hook',()=>parseObject(item.file).hooks.UserPromptSubmit
        .some(g=>g.hooks?.some(h=>equal(h,hook(c)))),'Reinstall the Claude hook.','Claude 훅을 다시 설치하세요.')
    }
  } else check('paused',()=>false,'Run harness resume.','harness resume을 실행하세요.',true)
  const modes=usage(dir)
  for (const id of new Set([c.lead,...c.workers,...Object.keys(agents).filter(id=>agents[id].ready)])) {
    const a=modes[id]
    check(id+' usage '+(a?.mode==='untracked'?'untracked':!a?.windows.length?'?':a.stale?'stale':'fresh'),()=>a?.mode==='untracked' || a?.windows.length && !a.stale,
      'Refresh usage in T3 or treat as unknown.','T3 사용량을 새로 고치거나 미상으로 취급하세요.',true)
  }
  check('data',()=>{
    const f=path.join(dir,'.probe-'+randomUUID())
    atomicWrite(f,'')
    fs.unlinkSync(f)
    return true
  },'Check data folder permissions.','데이터 폴더 권한을 확인하세요.')
  check('cloud',()=>!cloud(dir),'Move data outside cloud sync.','동기화 폴더 밖으로 데이터를 옮기세요.',true)
  let memory
  check('memory',()=>!(memory=readMemory(dir)).corrupt,'Repair invalid entries.jsonl lines.','entries.jsonl의 잘못된 줄을 복구하세요.')
  check('memory size',()=>memory?.notes.length<=2000,'Archive older notes.','오래된 기록을 보관하세요.',true)
  checks.push({name:c.lang==='ko'?'기본 메모리는 별도로 유지됩니다.':'Native agent memory remains separate.',status:'ok',fix:''})
  if (c.setupPending) checks.push({name:c.lang==='ko'?'설정 마무리 전':'setup not finished',status:'warn',
    fix:(c.lang==='ko'?'원할 때 리드 AI와 새 대화에 붙여 넣으세요: ':'When ready, paste into a new lead chat: ')+finishPrompt(c)})
  if (!c.setupPending || fs.existsSync(path.join(dir,'models.md')))
    check('models',()=>{lintModels(dir);return true},'Run harness lint-models.','harness lint-models를 실행하세요.')
  return checks
}
