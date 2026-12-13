#!/usr/bin/env node
const [command,...args]=process.argv.slice(2)
const has=key=>args.includes('--'+key)
const option=key=>has(key)?args[args.indexOf('--'+key)+1]:undefined
const print=value=>console.log(JSON.stringify(value,null,2))
async function run() {
  if (command==='usage') {
    const {usage,line}=await import('../lib/usage.mjs')
    if (has('line')) {
      const output=line()
      if (output) console.log(output)
    } else print(usage())
    return
  }
  const {UserError,writeText,readText}=await import('../lib/fsx.mjs')
  if (command==='memory'||command==='handoff') {
    const {parseArgs}=await import('node:util')
    const {dataHome}=await import('../lib/paths.mjs')
    const {save,search,handoff}=await import('../lib/memory.mjs')
    const [action,...rest]=args
    const keys=command==='memory'?{save:['kind','source','project','tags'],search:['project','limit']}:
      {read:[],write:['file']}
    if (!Object.hasOwn(keys,action)) throw new UserError('Invalid '+command+' action')
    const options=Object.fromEntries(keys[action].map(k=>[k,{type:'string'}]))
    let parsed
    try { parsed=parseArgs({args:rest,options,allowPositionals:true}) }
    catch { throw new UserError('Invalid '+command+' options') }
    const {values:v,positionals}=parsed, dir=dataHome(), text=positionals.join(' ')
    if (command==='handoff') {
      if (positionals.length!==1 || action==='write' && !v.file) throw new UserError('Expected project and --file for write')
      return console.log(handoff(dir,{action,project:text,content:v.file?readText(v.file).text:undefined}))
    }
    if (action==='save') return console.log(save(dir,{...v,text,tags:v.tags?.split(',').map(s=>s.trim())}))
    const limit=Number(v.limit??5)
    if (!Number.isSafeInteger(limit) || limit<1) throw new UserError('Expected a positive limit')
    return console.log(search(dir,{query:text,project:v.project,limit}))
  }
  if (command==='detect') {
    const {detect,toIni}=await import('../lib/detect.mjs')
    const report=detect()
    if (has('ini')) {
      if (!option('ini')) throw new UserError('Missing INI path')
      writeText(option('ini'),toIni(report))
    }
    if (has('json')||!has('ini')) print(report)
    return
  }
  if (command==='doctor') {
    const {doctor,redact}=await import('../lib/doctor.mjs')
    const checks=doctor()
    if (has('json') && !has('report')) print(checks)
    else for (const {name,status,fix} of checks) {
      const line=[status,name,fix].filter(Boolean).join('  ')
      console.log(has('report')?redact(line):line)
    }
    if (checks.some(c=>c.status==='fail')) process.exitCode=2
    return
  }
  const {loadConfig,fromIni,buildPlan,apply,preview,uninstall}=await import('../lib/plan.mjs')
  if (command==='install'||command==='plan') {
    const c=fromIni(option('config'),option('lang'))
    if (command==='plan') console.log(preview(c))
    else apply(buildPlan(c))
    return
  }
  if (!['pause','resume','uninstall','finish','lint-models','set-thresholds'].includes(command))
    throw new UserError('Expected detect, plan, install, uninstall, pause, resume, doctor, usage, memory, handoff, finish, lint-models or set-thresholds.')
  const c=loadConfig()
  if (command==='uninstall') return uninstall(c,has('delete-data'))
  if (command==='set-thresholds') {
    const t=structuredClone(c.thresholds??{})
    t.lead??={conserve:50,critical:75}; t.worker??={hardOnly:80,exhausted:95}
    const flags={'lead-conserve':['lead','conserve'],'lead-critical':['lead','critical'],
      'worker-hard-only':['worker','hardOnly'],'worker-exhausted':['worker','exhausted']}
    for (const [flag,[group,key]] of Object.entries(flags)) if (has(flag)) {
      const n=Number(option(flag))
      if (!Number.isInteger(n) || n<1 || n>100) throw new UserError('--'+flag+' must be an integer 1-100')
      t[group][key]=n
    }
    if (!(t.lead.conserve<t.lead.critical) || !(t.worker.hardOnly<t.worker.exhausted))
      throw new UserError('Expected lead conserve < critical and worker hard-only < exhausted')
    c.thresholds=t
    apply(buildPlan(c))
    return console.log(JSON.stringify(t))
  }
  if (command==='lint-models'||command==='finish') {
    if (command==='finish' && !has('done')) throw new UserError('Specify finish --done')
    const {lintModels}=await import('../lib/instructions.mjs')
    lintModels(c.dataDir)
    if (command==='lint-models') return console.log('OK')
    c.setupPending=false
  } else c.paused=command==='pause'
  apply(buildPlan(c))
}
try { await run() }
catch(e) {
  if (command!=='usage'||!has('line')) {
    const {UserError}=await import('../lib/fsx.mjs')
    process.exitCode=e instanceof UserError || ['EPERM','EACCES','ENOENT','EBUSY','ENOTDIR','EISDIR'].includes(e.code)?2:1
    console.error(command==='doctor'?'Check configuration and data access.':
      e instanceof SyntaxError?'Invalid configuration JSON.':e.message)
  }
}
