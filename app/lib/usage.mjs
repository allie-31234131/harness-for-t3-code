import path from 'node:path'
import { providers } from './detect.mjs'
import { dataHome } from './paths.mjs'
import { parseObject } from './jsonedit.mjs'

export function classify(agent,lead,thresholds={},now=Date.now()) {
  const windows=agent.windows.map(w=>{
    const reset=Date.parse(w.resetsAt)
    return {...w,started:Number.isFinite(reset),reset:reset<=now,usedPercent:reset<=now?0:w.usedPercent}
  })
  const stale=(!agent.checkedAt || now-Date.parse(agent.checkedAt)>1200000) && !windows.every(w=>w.reset)
  const used=Math.max(...windows.map(w=>w.usedPercent))
  const ahead=windows.some(w=>w.kind==='weekly' && w.started && !w.reset &&
    w.usedPercent>120-100*(Date.parse(w.resetsAt)-now)/((w.windowDurationMins||10080)*60000))
  let mode
  if (agent.billing==='paid') mode='paid-ask'
  // Provider reports no quota data at all (e.g. OpenCode free tiers): usable, watch for errors.
  else if (!windows.length && agent.untracked && !lead) mode='untracked'
  else if (stale || !windows.length) mode='unknown'
  else if (lead) mode=used>=(thresholds.lead?.critical??75)?'critical':
    used>=(thresholds.lead?.conserve??50)||ahead?'conserve':'normal'
  else mode=used>=(thresholds.worker?.exhausted??95)?'exhausted':
    used>=(thresholds.worker?.hardOnly??80)?'hard-only':'available'
  return {mode,windows,stale,checkedAt:agent.checkedAt,billing:agent.billing}
}
export function usage(dir=dataHome(),strict=false) {
  const config=parseObject(path.join(dir,'config.json'))
  if (strict && (config.paused || !config.lead || config.mode!=='full')) return ''
  const result={}
  for (const [id,a] of Object.entries(providers(strict))) if (a.ready)
    result[id]=classify(a,id===config.lead,config.thresholds)
  return result
}
export function line() {
  const result=usage(dataHome(),true)
  const labels={weekly:'wk',monthly:'mo',other:'other'}
  const parts=Object.entries(result).map(([id,a])=>{
    const windows=a.windows.map(w=>{
      const label=labels[w.kind] || (w.windowDurationMins?w.windowDurationMins/60+'h':'session')
      const reset=!w.started?' (not started)':w.kind==='session' && !w.reset?
        ' (resets '+((Date.parse(w.resetsAt)-Date.now())/3600000).toFixed(1)+'h)':''
      return label+' '+w.usedPercent+'%'+reset
    })
    return [id,...windows,'mode='+a.mode].join(' ')
  })
  return parts.length?'[usage] '+parts.join(' | ')+' | rules: '+path.join(dataHome(),'models.md'):''
}
