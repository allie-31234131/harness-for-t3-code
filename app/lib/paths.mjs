import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../../', import.meta.url))
export const home = os.homedir()
export const defaultData = path.join(home, '.t3-harness')
export const locator = path.join(defaultData, 'location.json')
export function dataHome() {
  if (process.env.T3H_DATA_DIR) return path.resolve(process.env.T3H_DATA_DIR)
  if (!fs.existsSync(locator)) return defaultData
  return JSON.parse(fs.readFileSync(locator,'utf8').replace(/^\uFEFF/, '')).dataDir
}
export function t3Paths() {
  const t3=process.env.T3H_T3_HOME || path.join(home,'.t3')
  return {t3,caches:path.join(t3,'caches'),settings:path.join(t3,'userdata','settings.json')}
}
export function providerHomes() {
  let instances
  try { instances=JSON.parse(fs.readFileSync(t3Paths().settings,'utf8').replace(/^\uFEFF/,'')).providerInstances } catch {}
  const homes={claude:path.join(home,'.claude'),codex:path.join(home,'.codex'),opencode:path.join(home,'.config','opencode')}
  const warnings=[]
  const usable=s=>typeof s==='string' && s.trim()
  for (const [id,key,variable] of [['claude','claudeAgent','CLAUDE_CONFIG_DIR'],['codex','codex','CODEX_HOME']]) {
    const instance=instances?.[key], env=instance?.environment
    const entry=Array.isArray(env) && env.findLast(e=>e?.name===variable && usable(e.value))
    const configured=usable(instance?.config?.homePath) || usable(entry?.value)
    const value=configured || usable(process.env[variable])
    if (!value) continue
    const dir=value.replace(/^~(?=[\\/]|$)/,()=>home)
    const unc=/^\\\\[^\\/]+[\\/][^\\/]+/.test(dir)
    if ((!/^[a-z]:[\\/]/i.test(dir) && !unc) || /[<>"|?*\x00-\x1f:]/.test(dir.slice(unc?0:2))) {
      warnings.push({id,source:configured?'T3 settings':variable})
    } else homes[id]=path.win32.normalize(dir)
  }
  return {homes,warnings}
}
export function cloud(dir) {
  return /(?:^|[\\/])(?:OneDrive|Dropbox|Google Drive|iCloudDrive)(?:[ \\/]|$)/i.test(dir) ||
    Object.entries(process.env).some(([k,v]) => /^onedrive/i.test(k) && v &&
      !path.relative(v,dir).startsWith('..') && !path.isAbsolute(path.relative(v,dir)))
}
