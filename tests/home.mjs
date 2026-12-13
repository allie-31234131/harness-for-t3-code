import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'

export const root=fileURLToPath(new URL('../',import.meta.url))
export const cli=path.join(root,'app/bin/harness.mjs')
export const read=f=>fs.readFileSync(f,'utf8')
export function write(f,s) {
  fs.mkdirSync(path.dirname(f),{recursive:true})
  fs.writeFileSync(f,s)
}
export function fake(list=['claudeAgent','codex','opencode','cursor'],custom=false) {
  const tmp=path.join(root,'.tmp')
  fs.mkdirSync(tmp,{recursive:true})
  const base=fs.mkdtempSync(path.join(tmp,'home-'))
  const home=path.join(base,'홍 길동')
  const t3=path.join(home,'fake-t3'),data=path.join(home,custom?'custom data':'.t3-harness')
  const claude=path.join(home,'fake-claude'), codex=path.join(home,'fake-codex')
  const env={...process.env,USERPROFILE:home,HOME:home,T3H_T3_HOME:t3,CLAUDE_CONFIG_DIR:claude,CODEX_HOME:codex}
  delete env.T3H_DATA_DIR
  const ini=path.join(home,'wizard.ini')
  const md=path.join(claude,'CLAUDE.md'), hooks=path.join(claude,'settings.json'),settings=path.join(t3,'userdata/settings.json')
  const cache=name=>path.join(t3,'caches',name+'.json')
  for (const name of list) {
    const x=JSON.parse(read(path.join(root,'tests/fixtures/samples',name+'.json')))
    x.auth={...x.auth,email:'never@example.invalid',label:'SECRET_LABEL',workspaceId:'SECRET_WORKSPACE'}
    x.url='https://example.invalid/org/SECRET_ORG'
    if (x.usageLimits) {
      x.usageLimits.checkedAt=new Date().toISOString()
      for (const w of x.usageLimits.windows) w.resetsAt=w.kind==='weekly'?null:new Date(Date.now()+3600000).toISOString()
    }
    write(cache(name),JSON.stringify(x))
  }
  const all=list.includes('claudeAgent')
  write(ini,['[install]','appDir='+path.resolve(root),'dataDir='+data,'nodePath='+process.execPath,
    'lead='+(all?'claude':'codex'),'workers='+(all?'codex,opencode':''),'mode=full','lang=en'].join('\r\n'))
  if (all) {
    write(md,'\uFEFFbefore\r\nline\r\n')
    write(hooks,'\uFEFF{\r\n  "hooks": {"UserPromptSubmit":[{"hooks":[{"type":"command","command":"keep"}]}]}\r\n}\r\n')
    write(settings,JSON.stringify({mcpServers:{other:{command:'keep'}}}))
  }
  const run=(...args)=>spawnSync(process.execPath,[cli,...args],{env,encoding:'utf8',timeout:10000,windowsHide:true})
  function cleanup() {
    if (path.dirname(base)!==tmp || !path.basename(base).startsWith('home-')) throw Error('unexpected path')
    fs.rmSync(base,{recursive:true,force:true,maxRetries:8,retryDelay:100})
  }
  return {home,t3,data,env,ini,md,hooks,settings,cache,run,cleanup,codex}
}
