import {createInterface} from 'node:readline'
import {readFileSync} from 'node:fs'
import {usage} from '../lib/usage.mjs'
import {save,search,handoff,kinds} from '../lib/memory.mjs'
import {UserError} from '../lib/fsx.mjs'
import {dataHome} from '../lib/paths.mjs'

const index=process.argv.indexOf('--data')
const dir=index<0?dataHome():process.argv[index+1]
const string={type:'string'}
function tool(name,description,properties,required,run) {
  return {name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},run}
}
const tools=[
  tool('harness_usage','Current usage modes per agent. Check before delegating.',{},[],()=>JSON.stringify(usage(dir))),
  tool('memory_search','Search shared lessons, decisions and preferences when starting project work or revisiting a decision.',{query:string,project:string,limit:{type:'integer',minimum:1}},['query'],args=>search(dir,args)),
  tool('memory_save','Save a short reusable lesson, decision or fact for all agents with a source. Never credentials.',{text:{...string,maxLength:1000},kind:{enum:kinds},project:string,
    tags:{type:'array',items:string},source:string},['text','kind','source'],args=>save(dir,args)),
  tool('handoff','Read or replace project STATUS (current state and next step) so another agent or session can continue.',{project:string,action:{enum:['read','write']},content:string},
    ['project','action'],args=>handoff(dir,args))
]
function call(params) {
  try {
    const tool=tools.find(t=>t.name===params?.name)
    if (!tool) throw new UserError('Unknown tool')
    const args=params.arguments??{}
    const {required,properties}=tool.inputSchema
    if (required.some(k=>!Object.hasOwn(args,k)) || Object.keys(args).some(k=>!Object.hasOwn(properties,k)))
      throw new UserError('Invalid tool arguments')
    return {content:[{type:'text',text:tool.run(args)}]}
  } catch(e) {
    return {isError:true,content:[{type:'text',text:e instanceof UserError?e.message:'Tool failed. Check data and arguments.'}]}
  }
}
function handle({id,method,params}) {
  if (id===undefined) return
  let result
  switch(method) {
    case 'initialize': result={protocolVersion:params?.protocolVersion??'2025-03-26',capabilities:{tools:{}},
      serverInfo:{name:'t3-harness',version:JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version}}; break
    case 'ping': result={}; break
    case 'tools/list': result={tools}; break
    case 'tools/call': result=call(params); break
    default: return {id,error:{code:-32601,message:'Method not found'}}
  }
  return {id,result}
}
for await (const line of createInterface({input:process.stdin,crlfDelay:Infinity})) {
  let response
  try { response=handle(JSON.parse(line)) }
  catch { response={id:null,error:{code:-32700,message:'Invalid JSON'}} }
  if (response) process.stdout.write(JSON.stringify({jsonrpc:'2.0',...response})+'\n')
}
