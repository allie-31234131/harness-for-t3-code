import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {fake,read,write,root} from './home.mjs'
import {classify} from '../app/lib/usage.mjs'
import {save,search,readMemory,handoff} from '../app/lib/memory.mjs'
import {render} from '../app/lib/instructions.mjs'

function fixture(t,...args) {
  const f=fake(...args)
  t.after(f.cleanup)
  f.ok=(...args)=>{
    const r=f.run(...args)
    assert.equal(r.status,0,r.stderr+r.stdout)
    return r.stdout
  }
  f.install=()=>f.ok('install','--config',f.ini)
  return f
}
const json=file=>JSON.parse(read(file).replace(/^\uFEFF/,''))
test('detection prefers the last T3 backend version and falls back to the desktop marker',t=>{
  const f=fixture(t)
  const runtime=path.join(f.t3,'userdata','server-runtime.json')
  const marker=path.join(f.t3,'userdata','desktop-last-started-version')
  const version=()=>JSON.parse(f.ok('detect')).t3.version
  assert.equal(version(),'')
  write(marker,'0.1.16\r\n')
  assert.equal(version(),'0.1.16')
  write(runtime,JSON.stringify({version:1,serverVersion:'0.1.18'}))
  assert.equal(version(),'0.1.18')
  f.install()
  assert.ok(JSON.parse(f.ok('doctor','--json')).some(check=>check.name==='T3 0.1.18' && check.status==='warn'))
  write(runtime,JSON.stringify({version:2,serverVersion:'0.1.18'}))
  assert.equal(version(),'0.1.16')
  write(runtime,'{invalid')
  assert.equal(version(),'0.1.16')
})

const privateData=/SECRET_|never@|workspaceId|auth\.|https?:|@|label/i
function snapshot(dir) {
  return fs.readdirSync(dir,{recursive:true}).filter(s=>fs.statSync(path.join(dir,s)).isFile())
    .map(s=>[s,read(path.join(dir,s))])
}
test('detection, dry run, install twice, diagnostics, pause, finish, uninstall',t=>{
  const f=fixture(t)
  const out=path.join(f.home,'detect.ini')
  const result=f.ok('detect','--json','--ini',out)
  assert.doesNotMatch(result+read(out),privateData)
  const {agents,env}=JSON.parse(result)
  assert.ok(env.nonAscii && env.space)
  assert.equal(agents.claude.billing,'subscription')
  assert.equal(agents.codex.billing,'subscription')
  assert.equal(agents.opencode.usage,false)
  assert.equal(agents.cursor.ready,false)
  assert.match(read(out),/\[agent.claude\][\s\S]*ready=1/)
  const before=snapshot(f.home)
  assert.match(f.ok('plan','--config',f.ini,'--lang','ko'),/설정/)
  assert.deepEqual(snapshot(f.home),before)
  f.install()
  const after=snapshot(f.home)
  f.install()
  assert.deepEqual(snapshot(f.home),after)
  assert.ok(json(path.join(f.data,'manifest.json')).changes.every(x=>/^[a-f0-9]{64}$/.test(x.sha256)))
  for (const file of [f.md,f.hooks]) {
    assert.ok(read(file).startsWith('\uFEFF'))
    assert.doesNotMatch(read(file),/(?<!\r)\n/)
  }
  assert.doesNotMatch(read(f.md),/Setup pending|FINISH\.md/)
  assert.match(f.ok('doctor'),/setup not finished.+FINISH\.md/)
  assert.match(read(f.hooks),/--t3h/)
  assert.doesNotMatch(f.ok('doctor','--report'),privateData)
  assert.ok(!JSON.parse(f.ok('doctor','--json')).some(c=>c.status==='fail'))
  const start=performance.now()
  const line=f.ok('usage','--line','--t3h')
  const ms=performance.now()-start
  t.diagnostic('usage --line '+ms.toFixed(1)+' ms')
  assert.ok(ms<300)
  assert.match(line,/^\[usage\].+not started.+opencode mode=untracked/)
  assert.doesNotMatch(line,privateData)
  f.ok('pause')
  assert.doesNotMatch(read(f.hooks)+read(f.md)+read(f.settings),/--t3h|t3-harness:begin|"t3-harness"/)
  assert.equal(f.ok('usage','--line'),'')
  f.ok('resume')
  const models=path.join(f.data,'models.md')
  const template=read(path.join(f.data,'models.template.md'))
  write(models,template+'| claude | invalid | coding |\n')
  assert.equal(f.run('lint-models').status,2)
  write(models,template+'| claude | '+agents.claude.modelIds[0]+' | coding |\n')
  f.ok('lint-models')
  f.ok('finish','--done')
  assert.doesNotMatch(f.ok('doctor'),/setup not finished/)
  f.install()
  assert.equal(json(path.join(f.data,'config.json')).setupPending,false)
  write(f.md,read(f.md)+'after\r\n')
  const config=json(f.settings)
  config.extra=true
  write(f.settings,JSON.stringify(config))
  f.ok('uninstall')
  assert.equal(read(f.md),'\uFEFFbefore\r\nline\r\nafter\r\n')
  assert.deepEqual(json(f.settings),{mcpServers:{other:{command:'keep'}},extra:true})
  assert.deepEqual(json(f.hooks).hooks.UserPromptSubmit,[{hooks:[{type:'command',command:'keep'}]}])
  assert.ok(fs.existsSync(models))
})
test('no T3, fallback and silent hook errors',t=>{
  const f=fixture(t,[])
  fs.mkdirSync(f.codex)
  const r=JSON.parse(f.ok('detect','--json'))
  assert.equal(r.t3.found,false)
  assert.equal(r.agents.codex.status,'unknown-auth')
  assert.equal(f.ok('usage','--line'),'')
  write(path.join(f.data,'config.json'),'{')
  const bad=f.run('usage','--line')
  assert.equal(bad.status,0)
  assert.equal(bad.stdout+bad.stderr,'')
})
test('broken JSON aborts before edits',t=>{
  const f=fixture(t)
  for (const file of [f.settings,f.hooks]) {
    const old=read(file)
    write(file,'{')
    const before=snapshot(f.home)
    const r=f.run('install','--config',f.ini)
    assert.equal(r.status,2)
    assert.match(r.stderr,/Invalid JSON/)
    assert.deepEqual(snapshot(f.home),before)
    write(file,old)
  }
})
test('codex only, custom data, light, paid, cache errors and delete-data',t=>{
  const f=fixture(t,['codex'],true)
  const cache=json(f.cache('codex'))
  cache.auth.type='API-key'
  write(f.cache('codex'),JSON.stringify(cache))
  write(f.ini,read(f.ini).replace('full','light').replace('lang=en','lang=ko'))
  f.install()
  const md=path.join(f.codex,'AGENTS.md')
  assert.match(read(md),/리더/)
  assert.doesNotMatch(read(md),/harness_usage/)
  assert.equal(JSON.parse(f.ok('usage','--json')).codex.mode,'paid-ask')
  assert.equal(f.ok('usage','--line'),'')
  write(f.ini,read(f.ini).replace('light','full'))
  f.install()
  write(f.cache('codex'),'{')
  assert.equal(f.ok('usage','--line'),'')
  f.ok('uninstall','--delete-data')
  assert.equal(fs.existsSync(f.data),false)
})
test('custom folder preserves unrelated files and original missing newline',t=>{
  const f=fixture(t,undefined,true)
  write(f.md,'no newline')
  const other=path.join(f.data,'projects','mine','notes.txt')
  write(other,'keep')
  const ini=path.join(f.data,'wizard.ini')
  write(ini,'unrelated')
  f.install()
  f.install()
  f.ok('uninstall','--delete-data')
  assert.equal(read(other),'keep')
  assert.equal(read(ini),'unrelated')
  assert.equal(read(f.md),'no newline')
})
test('thresholds, stale, reset, weekly pace and null reset',()=>{
  const now=Date.now()
  const mode=(used,lead=true,reset=null,age=0,kind='session')=>classify({
    checkedAt:new Date(now-age).toISOString(),windows:[{usedPercent:used,resetsAt:reset,kind}]
  },lead,{},now).mode
  assert.equal(mode(50),'conserve')
  assert.equal(mode(75),'critical')
  assert.equal(mode(80,false),'hard-only')
  assert.equal(mode(95,false),'exhausted')
  assert.equal(mode(90,true,null,1300000),'unknown')
  assert.equal(mode(90,true,new Date(now-1).toISOString(),1300000),'normal')
  assert.equal(mode(30,true,new Date(now+7*86400000).toISOString(),0,'weekly'),'conserve')
})
test('memory secrets, email, supersession, corrupt lines and limits',t=>{
  const f=fixture(t)
  const note={kind:'lesson',source:'test',text:'hello'}
  for (const text of ['-----BEGIN RSA PRIVATE KEY-----','sk-test','sk-ant-test','ghp_fake','github_pat_fake',
    'xoxa-test','xoxb-test','xoxp-test','AKIA1234567890123456','eyJxyz.eyJxyz.a','password: abc','token = 123456789012'])
    assert.throws(()=>save(f.data,{...note,text}),/secret/)
  assert.throws(()=>save(f.data,{...note,tags:['ghp_test']}))
  assert.throws(()=>save(f.data,{...note,text:'a'.repeat(1001)}))
  assert.throws(()=>handoff(f.data,{project:'a',action:'write',content:'한'.repeat(1500)}))
  save(f.data,{...note,text:'hello a@example.com'})
  const {notes}=readMemory(f.data)
  assert.doesNotMatch(notes[0].text,/@/)
  save(f.data,{...note,text:'new',supersedes:notes[0].id})
  assert.doesNotMatch(search(f.data,{query:'hello'}),/hello/)
  const file=path.join(f.data,'memory/entries.jsonl')
  write(file,read(file)+'broken\n')
  assert.equal(readMemory(f.data).corrupt,1)
  assert.match(search(f.data,{query:'new'}),/new/)
})
test('stdio protocol round trip',t=>{
  const f=fixture(t)
  const call=(name,args)=>['tools/call',{name,arguments:args}]
  const input=[['initialize',{protocolVersion:'2025-03-26'}],['notifications/initialized'],['tools/list'],['ping'],
    call('memory_save',{kind:'fact',source:'test',text:'검색 성공'}),call('memory_search',{query:'검색'}),
    call('handoff',{project:'Test project',action:'write',content:'OK'}),call('handoff',{project:'Test project',action:'read'}),
    call('memory_save',{kind:'fact',source:'test',text:'ghp_bad'}),call('harness_usage',{})]
    .map(([method,params],i)=>JSON.stringify({jsonrpc:'2.0',id:i===1?undefined:i,method,params})).join('\n')+'\n'
  const r=spawnSync(process.execPath,[path.join(root,'app/mcp/server.mjs'),'--data',f.data],
    {env:f.env,input,encoding:'utf8',timeout:3000})
  assert.equal(r.status,0,r.stderr)
  const replies=r.stdout.trim().split('\n').map(s=>JSON.parse(s).result)
  assert.equal(replies.length,9)
  assert.ok(replies[0].capabilities.tools)
  assert.equal(replies[1].tools.length,4)
  assert.match(replies[4].content[0].text,/Stored notes.*\n.*test.*성공/)
  assert.match(replies[6].content[0].text,/OK/)
  assert.equal(replies[7].isError,true)
  assert.match(replies[8].content[0].text,/codex/)
})
test('instruction size in both languages',t=>{
  const f=fixture(t)
  for (const lang of ['en','ko']) for (const name of ['lead','worker-implement','worker-research','finish','models.template']) {
    const body=render(name,{lang,lead:'claude',workers:['codex'],appDir:root,dataDir:f.data,mode:'full',setupPending:true})
    assert.ok(body.length<5900)
    assert.doesNotMatch(body,/\{\{/)
  }
})

test('korean substring search and models.md notes after table',async t=>{
  const {lintModels}=await import('../app/lib/instructions.mjs')
  const dir=fixture(t).data
  save(dir,{text:'배포 전에 기억을 꼭 확인하세요',kind:'lesson',source:'test'})
  assert.match(search(dir,{query:'기억 확인'}),/배포 전에/)
  fs.writeFileSync(path.join(dir,'models.md'),'# M\n| Provider | Model | Task |\n| --- | --- | --- |\n| codex | gpt-x | code |\n\nNotes: fallback to lead.\n')
  lintModels(dir,{codex:{ready:true,modelIds:['gpt-x']}})
})

test('T3 provider paths override process settings and are re-read on repair',t=>{
  const f=fixture(t)
  const claude=path.join(f.home,'Claude custom')
  const settings={providerInstances:{
    claudeAgent:{config:{homePath:claude},environment:[{name:'CLAUDE_CONFIG_DIR',value:'~/ignored'}]},
    codex:{environment:[null,{name:'CODEX_HOME',value:4},{name:'CODEX_HOME',value:'~/Codex custom'}]}
  }}
  write(f.settings,JSON.stringify(settings))
  f.install()
  const md=path.join(claude,'CLAUDE.md')
  assert.match(read(md),/t3-harness:begin/)
  assert.match(read(path.join(claude,'settings.json')),/--t3h/)
  assert.match(read(path.join(f.home,'Codex custom','AGENTS.md')),/t3-harness:begin/)
  assert.doesNotMatch(read(f.md),/t3-harness/)
  f.ok('doctor','--json')
  settings.providerInstances.claudeAgent.config.homePath='/mnt/c/wsl'
  settings.providerInstances.codex.config={homePath:'relative'}
  write(f.settings,JSON.stringify({...json(f.settings),...settings}))
  f.install()
  assert.doesNotMatch(read(md),/t3-harness:begin/)
  assert.match(read(path.join(f.home,'.claude','CLAUDE.md')),/t3-harness:begin/)
  assert.match(read(path.join(f.home,'.codex','AGENTS.md')),/t3-harness:begin/)
  assert.match(f.ok('doctor','--report'),/warn +claude home from T3 settings not usable: /)
})
test('CLI memory and Korean handoff round trip with safe project names',t=>{
  const f=fixture(t,undefined,true), project='블로그 리뉴얼'
  f.install()
  const file=path.join(f.home,'draft.md')
  write(file,'다음 단계는 테스트')
  f.ok('handoff','write',project,'--file',file)
  assert.match(f.ok('handoff','read',project),/다음 단계/)
  f.ok('memory','save','--kind','decision','--source','review','--project',project,'--tags','리뷰,개발','신규','디자인')
  assert.match(f.ok('memory','search','리뷰','디자인','--limit','1','--project',project),/신규 디자인/)
  assert.doesNotMatch(f.ok('memory','search','디자인','--project','다른 프로젝트'),/신규/)
  assert.equal(f.run('memory','save','--kind','lesson','oops').status,2)
  assert.equal(f.run('memory','search','text','--limit','NaN').status,2)
  for (const name of ['../a','a\\b','...','con','NUL.txt','COM1','lpt9','x.','x ','한'.repeat(61)])
    assert.throws(()=>handoff(f.data,{action:'read',project:name}),/project/)
  f.ok('uninstall','--delete-data')
  assert.ok(!fs.existsSync(f.data))
})
test('model errors identify every offending row and cap suggestions',async t=>{
  const f=fixture(t)
  const {lintModels}=await import('../app/lib/instructions.mjs')
  const modelIds=Array.from({length:17},(_,i)=>'model-'+i)
  write(path.join(f.data,'models.md'),'# Title\n\n| Provider | Model | Task |\n| --- | --- | --- |\n| missing | m | task |\n| off | m | task |\n| codex | bad | task |')
  assert.throws(()=>lintModels(f.data,{off:{ready:false},codex:{ready:true,modelIds}}),e=>{
    assert.match(e.message,/row 5 .*unknown provider\n.*row 6 .*provider not ready\n.*row 7 .*model not offered.*model-14/)
    assert.doesNotMatch(e.message,/model-15/)
    return true
  })
})
test('doctor report removes home, username and email even outside paths',async t=>{
  const {redact}=await import('../app/lib/doctor.mjs')
  assert.equal(redact('C:\\Users\\A.b\\x C:/Users/A.b/y prefixA.B test@example.org','C:\\Users\\A.b','A.b'),
    '~\\x ~/y prefix<user> [email]')
  const f=fixture(t)
  f.env.USERNAME='clauDE'
  f.install()
  assert.match(f.ok('doctor','--json'),/claude block/)
  assert.doesNotMatch(f.ok('doctor','--report'),/claude|@/i)
})
test('detect INI exposes only safe plans and reasons, and preview flags other hooks',t=>{
  const f=fixture(t), file=path.join(f.home,'detect.ini')
  const cache=json(f.cache('codex'))
  cache.auth.type='never@example.invalid'
  cache.auth.status='unauthenticated'
  write(f.cache('codex'),JSON.stringify(cache))
  f.ok('detect','--ini',file)
  const ini=read(file)
  assert.match(ini,/reason=ready\s+plan=Claude Pro/)
  assert.match(ini,/reason=sign-in needed\s+plan=\r?\n/)
  assert.match(ini,/reason=not installed/)
  assert.doesNotMatch(ini,/email|workspaceId|SECRET_|@|label/i)
  cache.auth.status='authenticated'
  write(f.cache('codex'),JSON.stringify(cache))
  assert.match(f.ok('plan','--config',f.ini),/Existing Claude message hook found; both will run/)
  assert.match(f.ok('plan','--config',f.ini,'--lang','ko'),/두 훅/)
})

test('finish guide numbers steps, lists instruction files, and tunes thresholds safely',t=>{
  const f=fixture(t)
  for (const [lang,mode,workers,tuned] of [['en','full',['codex'],true],['ko','light',[],false]]) {
    const body=render('finish',{lang,lead:'claude',workers,appDir:root,dataDir:f.data,nodePath:'C:\\node.exe',mode,setupPending:true})
    const steps=body.split('\n').filter(l=>/^\d+\. /.test(l)).map(l=>parseInt(l))
    assert.deepEqual(steps,steps.map((_,i)=>i+1))
    assert.doesNotMatch(body,/^#\. |\{\{/m)
    assert.match(body,/CLAUDE\.md/)
    assert.equal(/set-thresholds/.test(body),tuned)
    assert.equal(/AGENTS\.md/.test(body),workers.length>0)
  }
  f.install()
  assert.equal(f.run('set-thresholds','--lead-conserve','90').status,2)
  assert.equal(f.run('set-thresholds','--worker-exhausted','abc').status,2)
  f.ok('set-thresholds','--lead-conserve','60','--lead-critical','85')
  const c=json(path.join(f.data,'config.json'))
  assert.deepEqual(c.thresholds,{lead:{conserve:60,critical:85},worker:{hardOnly:80,exhausted:95}})
  assert.equal(c.setupPending,true)
  assert.ok(!JSON.parse(f.ok('doctor','--json')).some(x=>x.status==='fail'))
})

test('T3-normalized MCP entry (enabled/transport) is accepted by doctor, finish, repair and uninstall',t=>{
  const f=fixture(t)
  f.install()
  const s=json(f.settings), e=s.mcpServers['t3-harness']
  s.mcpServers['t3-harness']={enabled:true,transport:{type:'stdio',command:e.command,args:e.args,env:[]}}
  write(f.settings,JSON.stringify(s,null,2))
  assert.ok(!JSON.parse(f.ok('doctor','--json')).some(x=>x.status==='fail'))
  const models=path.join(f.data,'models.md')
  const {agents}=JSON.parse(f.ok('detect','--json'))
  write(models,read(path.join(f.data,'models.template.md'))+'| claude | '+agents.claude.modelIds[0]+' | coding |\n')
  f.ok('finish','--done')
  f.install()
  assert.deepEqual(json(f.settings).mcpServers['t3-harness'].transport.env,[])
  const off=json(f.settings); off.mcpServers['t3-harness'].enabled=false; write(f.settings,JSON.stringify(off))
  const r=f.run('doctor','--json')
  assert.equal(r.status,2)
  assert.ok(JSON.parse(r.stdout).some(x=>x.name==='MCP enabled' && x.status==='fail'))
  f.ok('uninstall')
  assert.ok(!json(f.settings).mcpServers?.['t3-harness'])
})

test('one version source: package.json matches CHANGELOG and the MCP server',()=>{
  const {version}=JSON.parse(fs.readFileSync(path.join(root,'app','package.json'),'utf8'))
  assert.match(version,/^\d+\.\d+\.\d+$/)
  assert.equal(fs.readFileSync(path.join(root,'CHANGELOG.md'),'utf8').match(/^## (\S+)/m)?.[1],version,'Add a CHANGELOG entry for '+version)
  const r=spawnSync(process.execPath,[path.join(root,'app','mcp','server.mjs')],{encoding:'utf8',
    input:JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize',params:{}})+'\n'})
  assert.equal(JSON.parse(r.stdout.trim().split('\n')[0]).result.serverInfo.version,version)
})
