import { UserError } from './fsx.mjs'

function markers(id) {
  return ['begin','end'].map(side=>'<!-- t3-harness:'+side+' '+id+' -->')
}
function span(text,id) {
  const [a,b]=markers(id)
  const start=text.indexOf(a), end=text.indexOf(b)
  if (start===-1 && end===-1) return null
  if (start<0 || end<start || start!==text.lastIndexOf(a) || end!==text.lastIndexOf(b))
    throw new UserError('Repair incomplete or duplicate harness markers: '+id)
  return [start,end+b.length]
}
export const hasBlock=(text,id)=>!!span(text,id)
export function upsertBlock(text,id,body) {
  const [a,b]=markers(id), range=span(text,id)
  const eol=text.includes('\r\n')?'\r\n':'\n'
  const block=[a,body.trim().replace(/\r?\n/g,eol),b].join(eol)
  if (range) return text.slice(0,range[0])+block+text.slice(range[1])
  return text+(text && !text.endsWith('\n')?eol:'')+block+eol
}
export function removeBlock(text,id) {
  const range=span(text,id)
  return range ? text.slice(0,range[0])+text.slice(range[1]).replace(/^\r?\n/,'') : text
}
