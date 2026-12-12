import fs from 'node:fs'
import path from 'node:path'
import { randomUUID, createHash } from 'node:crypto'

export class UserError extends Error {}
export const sha256 = data => createHash('sha256').update(data).digest('hex')
const wait = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms)
export function atomicWrite(file,data,expected) {
  fs.mkdirSync(path.dirname(file),{recursive:true})
  const tmp = file+'.'+randomUUID()+'.tmp'
  try {
    fs.writeFileSync(tmp,data,{flag:'wx',mode:0o600})
    for (let attempt=0;;attempt++) {
      if (expected !== undefined && (fs.existsSync(file) ? sha256(fs.readFileSync(file)) : null) !== expected)
        throw new UserError('File changed during edit. Retry: '+file)
      try { fs.renameSync(tmp,file); break }
      catch(e) {
        if (!['EBUSY','EPERM'].includes(e.code) || attempt>=5) throw e
        wait(20*(attempt+1))
      }
    }
  } finally { fs.rmSync(tmp,{force:true}) }
}
export function readText(file) {
  const bytes = fs.existsSync(file) ? fs.readFileSync(file) : null
  const raw = bytes?.toString('utf8') ?? ''
  const bom = raw.startsWith('\uFEFF') ? '\uFEFF' : ''
  return {text:raw.slice(bom.length),bom,eol:raw.includes('\r\n')?'\r\n':'\n',hash:bytes?sha256(bytes):null}
}
export function writeText(file,text,old=readText(file)) {
  const raw = old.bom+text.replace(/\r?\n/g,old.eol)
  const hash = sha256(raw)
  if (hash!==old.hash) atomicWrite(file,raw,old.hash)
  return hash
}
export function backupFile(file,dir) {
  if (!fs.existsSync(file)) return null
  const dest=path.join(dir,sha256(file).slice(0,16)+'-'+path.basename(file))
  atomicWrite(dest,fs.readFileSync(file))
  return dest
}
export function withLock(dir,fn) {
  fs.mkdirSync(dir,{recursive:true})
  const lock=path.join(dir,'.lock'), start=Date.now()
  for (;;) {
    try { fs.mkdirSync(lock); break }
    catch(e) {
      if (e.code!=='EEXIST') throw e
      try { if (Date.now()-fs.statSync(lock).mtimeMs>10000) fs.rmdirSync(lock) }
      catch(err) { if (err.code!=='ENOENT') throw err }
      if (Date.now()-start>10500) throw new UserError('Data busy. Retry later.')
      wait(25)
    }
  }
  try { return fn() } finally { fs.rmdirSync(lock) }
}
