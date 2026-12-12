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
export const t3 = process.env.T3H_T3_HOME || path.join(home,'.t3')
export const caches = path.join(t3,'caches')
export const settings = path.join(t3,'userdata','settings.json')
export const homes = {
  claude: process.env.CLAUDE_CONFIG_DIR || path.join(home,'.claude'),
  codex: process.env.CODEX_HOME || path.join(home,'.codex'),
  opencode: path.join(home,'.config','opencode')
}
export function cloud(dir) {
  return /(?:^|[\\/])(?:OneDrive|Dropbox|Google Drive|iCloudDrive)(?:[ \\/]|$)/i.test(dir) ||
    Object.entries(process.env).some(([k,v]) => /^onedrive/i.test(k) && v &&
      !path.relative(v,dir).startsWith('..') && !path.isAbsolute(path.relative(v,dir)))
}
