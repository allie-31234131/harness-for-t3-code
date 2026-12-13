import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual as equal} from 'node:util'
import {dataHome,defaultData,locator,providerHomes,t3Paths,cloud} from './paths.mjs'
import {UserError,readText,writeText,atomicWrite,backupFile,withLock,sha256} from './fsx.mjs'
import {parseObject,editJson} from './jsonedit.mjs'
import {hasBlock,upsertBlock,removeBlock} from './blocks.mjs'
import {render} from './instructions.mjs'
import {providers} from './detect.mjs'

export function validate(c) {
  const {homes}=providerHomes()
  const ids=[c.lead,...(Array.isArray(c.workers)?c.workers:[])]
  if (!Array.isArray(c.workers) || !ids.every(id=>Object.hasOwn(homes,id)) || new Set(ids).size!==ids.length ||
    !['light','full'].includes(c.mode) || !['en','ko'].includes(c.lang) ||
    ![c.nodePath,c.appDir,c.dataDir].every(s=>typeof s==='string' && path.isAbsolute(s) && !/["\r\n]/.test(s)))
    throw new UserError('Invalid install configuration. Check paths, agents, mode and language.')
  return c
}
export function loadConfig(dir=dataHome()) {
  const c=validate(parseObject(path.join(dir,'config.json')))
  if (path.resolve(c.dataDir)!==path.resolve(dir)) throw new UserError('Data directory mismatch')
  return c
}
export function fromIni(file,lang) {
  if (!file) throw new UserError('Specify --config <ini>')
  const bytes=fs.readFileSync(file)
  const text=bytes.toString(bytes[0]===255 && bytes[1]===254?'utf16le':'utf8')
  let active=false
  const ini=Object.create(null)
  for (const line of text.split(/\r?\n/).map(s=>s.trim())) {
    if (line.startsWith('[')) active=line.toLowerCase()==='[install]'
    const i=line.indexOf('=')
    if (active && i>0) ini[line.slice(0,i).trim()]=line.slice(i+1).trim().replace(/^"(.*)"$/,'$1')
  }
  const {appDir,dataDir,nodePath,lead,mode}=ini
  const old=dataDir && path.isAbsolute(dataDir)?parseObject(path.join(dataDir,'config.json')):{}
  const workers=(ini.workers||'').split(',').map(s=>s.trim()).filter(Boolean)
  const c=validate({...old,appDir,dataDir,nodePath,lead,mode,workers,lang:lang||ini.lang,
    thresholds:old.thresholds??{lead:{conserve:50,critical:75},worker:{hardOnly:80,exhausted:95}},
    setupPending:old.setupPending??true,paused:false})
  const agents=providers()
  if (![lead,...workers].every(id=>agents[id]?.ready)) throw new UserError('Selected agent is not ready. Check T3.')
  return c
}
// T3 0.1.16 rewrites {command,args} into {enabled,transport:{type:'stdio',command,args,env}}. Compare launch only.
export function launchOf(e) {
  const t=e && typeof e==='object' && e.transport && typeof e.transport==='object'?e.transport:e
  return t && typeof t==='object' && (!t.type || t.type==='stdio') && typeof t.command==='string' && Array.isArray(t.args)?
    {command:t.command,args:t.args}:null
}
export const sameLaunch=(a,b)=>!!launchOf(a) && equal(launchOf(a),launchOf(b))
export function mcpEntry(c) {
  return {command:c.nodePath,args:[path.join(c.appDir,'app','mcp','server.mjs'),'--data',c.dataDir]}
}
export function hook(c) {
  return {type:'command',command:'"'+c.nodePath+'" "'+path.join(c.appDir,'app','bin','harness.mjs')+'" usage --line --t3h',timeout:5}
}
const ours=h=>h?.type==='command' && /(?:^|\s)--t3h(?:\s|$)/.test(h.command)
function object(v) { return v && typeof v==='object' && !Array.isArray(v) }
function changeSettings(value,item,c,remove,previous) {
  const key='t3-harness'
  if (item.action==='mcp') {
    if (!Object.hasOwn(value,'mcpServers')) value.mcpServers={}
    const map=value.mcpServers
    if (!object(map)) throw new UserError('Invalid mcpServers in '+item.file)
    if (Object.hasOwn(map,key) && !sameLaunch(map[key],previous?.entry) && !sameLaunch(map[key],mcpEntry(c)))
      throw new UserError('Conflicting t3-harness MCP entry. Check '+item.file)
    if (remove) {
      delete map[key]
      if (!Object.keys(map).length && !item.hadParent) delete value.mcpServers
    } else if (!sameLaunch(map[key],mcpEntry(c))) {
      const old=map[key]
      // Keep T3's own shape (enabled flag, env) when it already converted the entry.
      map[key]=old?.transport && typeof old.transport==='object'?{...old,transport:{...old.transport,...mcpEntry(c)}}:mcpEntry(c)
    }
  } else {
    if (!Object.hasOwn(value,'hooks')) value.hooks={}
    const hooks=value.hooks
    if (!object(hooks)) throw new UserError('Invalid hooks in '+item.file)
    const groups=Object.hasOwn(hooks,'UserPromptSubmit')?hooks.UserPromptSubmit:[]
    if (!Array.isArray(groups)) throw new UserError('Invalid UserPromptSubmit in '+item.file)
    hooks.UserPromptSubmit=groups.flatMap(group=>{
      if (ours(group)) return []
      if (!Array.isArray(group?.hooks) || !group.hooks.some(ours)) return [group]
      const rest=group.hooks.filter(h=>!ours(h))
      return rest.length?[{...group,hooks:rest}]:[]
    })
    if (!remove) hooks.UserPromptSubmit.push({hooks:[hook(c)]})
    else if (!hooks.UserPromptSubmit.length && !item.hadList) delete hooks.UserPromptSubmit
    if (!Object.keys(hooks).length && !item.hadParent) delete value.hooks
  }
}
export function targets(c) {
  const {homes}=providerHomes(), {settings}=t3Paths()
  const list=[{action:'mcp',file:settings,id:'t3-harness',entry:mcpEntry(c)}]
  for (const id of [c.lead,...c.workers]) {
    const role=id===c.lead?'lead':id==='opencode'?'worker-research':'worker-implement'
    list.push({action:'block',file:path.join(homes[id],id==='claude'?'CLAUDE.md':'AGENTS.md'),id,role})
    if (id==='claude' && c.mode==='full')
      list.push({action:'hook',file:path.join(homes.claude,'settings.json'),id:'--t3h'})
  }
  return list
}
const same=(a,b)=>a.file===b.file && a.action===b.action
export function buildPlan(c,operation='install') {
  const dir=c.dataDir, manifest=path.join(dir,'manifest.json')
  const state=parseObject(manifest)
  const old=state.targets??[]
  const desired=c.paused || operation==='uninstall'?[]:targets(c)
  const steps=[]
  const ko=c.lang==='ko'
  const names={claude:'Claude',codex:'Codex',opencode:'OpenCode'}
  const roles={lead:ko?'총괄':'lead','worker-implement':ko?'구현 작업자':'implementer','worker-research':ko?'조사 작업자':'researcher'}
  const files={'config.json':ko?'하네스 설정':'harness settings','FINISH.md':ko?'마무리 점검 안내':'final-check guide',
    'models.template.md':ko?'모델 표 양식':'model table template','location.json':ko?'데이터 위치 기록':'data location',
    'manifest.json':ko?'변경 기록 (제거용)':'change record (for uninstall)'}
  const describe=item=>{
    if (item.action==='mcp') return ko?'T3에 하네스 도구(MCP) 등록':'Register harness tools (MCP) in T3'
    if (item.action==='hook') return ko?'Claude 메시지마다 사용량 한 줄 전달 (hook)':'Claude usage line on each message (hook)'
    if (item.action==='block') return (ko?names[item.id]+' 지침 파일에 하네스 구간 ('+roles[item.role]+')':
      'Harness section in '+names[item.id]+' instructions ('+roles[item.role]+')')
    return files[item.id]??item.id
  }
  const add=(item,body,original,json=false)=>{
    const how=item.remove?(ko?'제거':'Remove'):original.hash===null?(ko?'새 파일':'New file'):
      item.action==='data'||item.action==='manifest'?(ko?'갱신':'Update'):(ko?'백업 후 수정':'Back up, then edit')
    steps.push({...item,body,original,json,summary:'['+how+'] '+describe(item)})
  }
  for (const item of [...old.filter(x=>!desired.some(y=>same(x,y))).map(x=>({...x,remove:true})),...desired]) {
    const original=readText(item.file)
    const prev=old.find(x=>same(x,item))
    if (item.remove && original.hash===null) continue
    if (item.action==='block') {
      if (item.remove && !hasBlock(original.text,item.id)) continue
      item.addedNewline=prev?.addedNewline??!!(original.text && !original.text.endsWith('\n') && !hasBlock(original.text,item.id))
      let body=item.remove?removeBlock(original.text,item.id):upsertBlock(original.text,item.id,render(item.role,c))
      if (item.remove && item.addedNewline && original.text.endsWith('<!-- t3-harness:end '+item.id+' -->'+original.eol))
        body=body.replace(/\r?\n$/,'')
      add(item,body,original)
    } else {
      const value=parseObject(item.file,original)
      item.hadParent=prev?.hadParent??Object.hasOwn(value,item.action==='hook'?'hooks':'mcpServers')
      item.hadList=prev?.hadList??!!value.hooks?.UserPromptSubmit
      const before=structuredClone(value)
      changeSettings(value,item,c,item.remove,prev)
      if (!item.remove || !equal(before,value)) add(item,value,original,true)
    }
  }
  function data(file,body,json=false) {
    const original=readText(file)
    if (json) parseObject(file,original)
    add({action:'data',id:path.basename(file),file},body,original,json)
  }
  if (operation!=='uninstall') {
    data(path.join(dir,'config.json'),c,true)
    for (const [id,name] of [['FINISH.md','finish'],['models.template.md','models.template']])
      data(path.join(dir,id),render(name,c))
    if (dir!==defaultData || fs.existsSync(locator)) data(locator,{dataDir:dir},true)
  }
  const original=readText(manifest)
  if (!equal(state,parseObject(manifest,original))) throw new UserError('Manifest changed. Retry.')
  add({action:'manifest',id:'manifest.json',file:manifest},{...state,targets:desired},original,true)
  return steps
}
export function preview(c) {
  const steps=buildPlan(c)
  const rows=steps.map(s=>s.summary+'\n    '+s.file)
  if (steps.some(s=>s.action==='hook' && !s.remove && s.body.hooks.UserPromptSubmit.some(g=>
    Array.isArray(g?.hooks)?g.hooks.some(h=>!ours(h)):!!g?.type && !ours(g))))
    rows.unshift(c.lang==='ko'?'기존 Claude 메시지 훅이 있습니다. 두 훅이 모두 실행됩니다.':'Existing Claude message hook found; both will run.')
  if (cloud(c.dataDir)) rows.unshift(c.lang==='ko'?'주의: 클라우드 동기화 폴더입니다.':'Warning: cloud-synced folder.')
  return rows.join('\n')
}
export function apply(plan) {
  const last=plan.at(-1)
  const dir=path.dirname(last.file)
  return withLock(dir,()=>{
    const backupDir=path.join(dir,'backups',Date.now()+'-'+randomUUID())
    const changes=[]
    try {
      for (const step of plan) {
        const {file,original,action,id,json,body}=step
        if (step===last) body.changes=[...(body.changes??[]),...changes]
        const raw=json?JSON.stringify(body,null,2)+'\n':body
        if (raw.replace(/\r?\n/g,original.eol)===original.text && original.hash!==null) continue
        if (readText(file).hash!==original.hash) throw new UserError('File changed. Retry: '+file)
        const backup=backupFile(file,backupDir)
        const hash=json?editJson(file,()=>body,original):writeText(file,body,original)
        changes.push({file,action,id,backup,before:original.hash,sha256:hash})
      }
    } catch(e) {
      for (const change of changes.reverse()) {
        if (readText(change.file).hash!==change.sha256) continue
        if (change.backup) atomicWrite(change.file,fs.readFileSync(change.backup),change.sha256)
        else fs.unlinkSync(change.file)
      }
      throw e
    }
    if (changes.length) {
      try {
        const log=path.join(dir,'logs','harness.log')
        const old=readText(log)
        const row=new Date().toISOString()+' applied '+changes.length+' changes\n'
        if (Buffer.byteLength(old.text+row)>1048576) {
          atomicWrite(log+'.1',old.text)
          writeText(log,row,old)
        } else writeText(log,old.text+row,old)
      } catch { /* Diagnostics must never invalidate an applied plan. */ }
    }
  })
}
export function uninstall(c,deleteData=false) {
  const dir=path.resolve(c.dataDir)
  const state=parseObject(path.join(dir,'manifest.json'))
  if (deleteData && (!Array.isArray(state.changes) || dir===path.parse(dir).root))
    throw new UserError('Missing manifest or unsafe data directory')
  apply(buildPlan(c,'uninstall'))
  if (!deleteData) return
  // Never recursively erase a user-selected location or follow junctions.
  const folders=new Set([dir])
  function remove(...parts) {
    let target=dir
    for (const part of parts) {
      const child=path.resolve(target,part)
      if (path.dirname(child)!==target || !fs.existsSync(child) || fs.lstatSync(child).isSymbolicLink()) return
      target=child
      if (fs.statSync(target).isDirectory()) folders.add(target)
    }
    if (fs.statSync(target).isFile()) fs.unlinkSync(target)
  }
  const changes=parseObject(path.join(dir,'manifest.json')).changes
  for (const {backup} of changes) if (backup) {
    const parts=path.relative(dir,backup).split(path.sep)
    if (parts.length===3 && parts[0]==='backups' && /^\d+-[\da-f-]+$/.test(parts[1])) {
      remove(...parts)
      remove('backups',parts[1],sha256(path.join(dir,'manifest.json')).slice(0,16)+'-manifest.json')
    }
  }
  const projects=path.join(dir,'projects')
  if (fs.existsSync(projects) && !fs.lstatSync(projects).isSymbolicLink())
    for (const name of fs.readdirSync(projects)) if (/^[\p{L}\p{N}-]+$/u.test(name)) remove('projects',name,'STATUS.md')
  remove('memory','entries.jsonl')
  for (const file of ['harness.log','harness.log.1']) remove('logs',file)
  for (const name of ['manifest.json','config.json','FINISH.md','models.template.md','models.md']) remove(name)
  const wizard=path.join(dir,'wizard.ini')
  if (fs.existsSync(wizard) && fs.lstatSync(wizard).isFile() &&
      readText(wizard).text.replaceAll('\r','').startsWith('[install]\nappDir='+c.appDir+'\ndataDir='+c.dataDir+'\n'))
    remove('wizard.ini')
  if (parseObject(locator).dataDir===c.dataDir) fs.unlinkSync(locator)
  for (const folder of [...folders].reverse()) if (!fs.readdirSync(folder).length) fs.rmdirSync(folder)
}
