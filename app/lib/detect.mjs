import fs from 'node:fs'
import path from 'node:path'
import {home,providerHomes,t3Paths,cloud,dataHome} from './paths.mjs'

export function providers(strict=false) {
  const {homes}=providerHomes(), {caches}=t3Paths()
  const files = new Map([['claude','claudeAgent'],['codex','codex'],['opencode','opencode']])
  if (fs.existsSync(caches)) for (const file of fs.readdirSync(caches)) {
    if (!/^[a-z][a-z0-9_-]*\.json$/i.test(file)) continue
    const name=file.slice(0,-5)
    if (name!=='claudeAgent' && (name!=='claude'||!fs.existsSync(path.join(caches,'claudeAgent.json'))))
      files.set(name,name)
  }
  const agents={}
  for (const [id,name] of files) {
    const file=path.join(caches,name+'.json')
    let x
    try { x=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')) }
    catch(e) { if (strict && e.code!=='ENOENT') throw e }
    if (!Object.hasOwn(homes,id) && typeof x?.installed!=='boolean') continue
    const type=typeof x?.auth?.type==='string'?x.auth.type:''
    const plan=/^[\w .+-]{1,40}$/.test(type)?type:''
    const billing=/api/i.test(type)?'paid':/^(Claude (Pro|Max|Team)|chatgpt)$/i.test(type)?'subscription':'unknown'
    const installed=x ? x.installed===true : fs.existsSync(homes[id])
    const enabled=x?.enabled===true
    const ready=installed && enabled && x.status==='ready' && !['unauthenticated','error'].includes(x.auth?.status)
    const reason=ready?'ready':!x?'not detected':!installed?'not installed':!enabled?'turned off in T3':
      ['unauthenticated','error'].includes(x.auth?.status) || x.status==='unauthenticated'?'sign-in needed':'not detected'
    const modelIds=Array.isArray(x?.models)?x.models.map(m=>m?.slug||m?.id)
      .filter(s=>typeof s==='string' && /^[\w./:+-]+$/.test(s) && !s.includes('://')):[]
    const limits=x?.usageLimits
    const windows=Array.isArray(limits?.windows)?limits.windows.filter(w=>Number.isFinite(w?.usedPercent)).map(w=>({
      id:typeof w.id==='string' && /^[\w-]+$/.test(w.id)?w.id:null,
      kind:['session','weekly','monthly'].includes(w.kind)?w.kind:'other',
      usedPercent:w.usedPercent,windowDurationMins:Number.isFinite(w.windowDurationMins)?w.windowDurationMins:null,
      resetsAt:date(w.resetsAt)
    })):[]
    agents[id]={installed,enabled,ready,billing,reason,plan,models:modelIds.length,modelIds,usage:!!windows.length,
      status:ready?'ready':!x && installed?'unknown-auth':'unavailable',windows,untracked:!windows.length && limits?.unavailable?.reason==='unsupported',checkedAt:date(limits?.checkedAt)}
  }
  return agents
}
const date=v=>typeof v==='string' && Number.isFinite(Date.parse(v))?new Date(v).toISOString():null

function lastServerVersion(t3) {
  const userdata=path.join(t3,'userdata')
  const valid=s=>typeof s==='string' && /^v?\d+(\.\d+){1,3}(-[\w.-]+)?$/.test(s)
  try {
    const state=JSON.parse(fs.readFileSync(path.join(userdata,'server-runtime.json'),'utf8').replace(/^\uFEFF/,''))
    if (state?.version===1 && valid(state.serverVersion)) return state.serverVersion.replace(/^v/,'')
  } catch {}
  try {
    const s=fs.readFileSync(path.join(userdata,'desktop-last-started-version'),'utf8').trim()
    if (valid(s)) return s.replace(/^v/,'')
  } catch {}
  return ''
}

export function detect(dir=dataHome()) {
  const {t3,caches}=t3Paths()
  const version=lastServerVersion(t3)
  const env={nodeVersion:process.version,nodePath:process.execPath,os:process.platform,arch:process.arch,
    nonAscii:/[^\x00-\x7F]/.test(home),space:/\s/.test(home),oneDrive:cloud(dir),
    winget:(process.env.PATH||'').split(path.delimiter).some(p=>fs.existsSync(path.join(p,'winget.exe')))}
  const agents=providers()
  for (const a of Object.values(agents)) { delete a.windows; delete a.checkedAt; delete a.untracked }
  return {env,t3:{found:fs.existsSync(caches),version},agents}
}
export function toIni({env,t3,agents}) {
  function section(key,fields) {
    return ['['+key+']',...Object.entries(fields).filter(([,v])=>!Array.isArray(v))
      .map(([k,v])=>k+'='+(typeof v==='boolean'?Number(v):v))].join('\r\n')+'\r\n'
  }
  return section('env',env)+section('t3',t3)+Object.entries(agents).map(([id,a])=>section('agent.'+id,a)).join('')
}
