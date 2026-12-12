import fs from 'node:fs'
import {readText,writeText,atomicWrite,UserError} from './fsx.mjs'

export function parseObject(file,old=readText(file)) {
  if (old.hash===null) return {}
  try {
    const value=JSON.parse(old.text)
    if (value && typeof value==='object' && !Array.isArray(value)) return value
  } catch {}
  throw new UserError('Invalid JSON object. Repair this file first: '+file)
}
export function editJson(file,fn,old=readText(file)) {
  const value=parseObject(file,old)
  const output=JSON.stringify(fn(value) ?? value,null,2)+'\n'
  parseObject(file,{text:output})
  const hash=writeText(file,output,old)
  try {
    const saved=readText(file)
    if (saved.hash!==hash) throw new UserError('Concurrent change: '+file)
    parseObject(file,saved)
  } catch(e) {
    if (readText(file).hash===hash) {
      if (old.hash===null) fs.unlinkSync(file)
      else atomicWrite(file,old.bom+old.text,hash)
    }
    throw e
  }
  return hash
}
