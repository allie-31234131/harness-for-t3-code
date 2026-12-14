import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {fake, read, root} from '../tests/home.mjs'

const appId = '{01B923BC-A145-41D8-9C1B-EA95A576220C}'
const {version} = JSON.parse(fs.readFileSync(path.join(root,'app','package.json'),'utf8'))
const setup = path.join(root,'dist','T3Harness-Setup-'+version+'.exe')
const silent = ['/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SHORTCUT=0']
function cleanRegistry() {
  for (const key of ['T3Harness', 'Microsoft\\Windows\\CurrentVersion\\Uninstall\\'+appId+'_is1']) {
    assert.equal(spawnSync('reg',['query','HKCU\\Software\\'+key],{windowsHide:true}).status,1,
      'Existing T3 Harness registration. Run this test only on a clean machine.')
  }
}
for (const scenario of ['no-agents','busy','defaults','explicit','upgrade','broken-unhook']) {
  cleanRegistry()
  const h = fake(scenario==='no-agents' ? [] : undefined,true)
  const dir = path.join(h.home,'App Folder')
  const un = path.join(dir,'unins000.exe')
  const log = path.join(h.home,'setup.log')
  const ini = path.join(h.data,'wizard.ini')
  function run(exe,args) {
    const r = spawnSync(exe,args,{env:h.env,encoding:'utf8',timeout:60000,windowsHide:true})
    if (r.error) throw r.error
    console.log(scenario,path.basename(exe),'exit',r.status)
    if (r.stdout) console.log(r.stdout.trim())
    return r.status
  }
  try {
    if (scenario==='busy') {
      const lock = path.join(h.data,'.lock')
      fs.mkdirSync(path.join(lock,'occupied'),{recursive:true})
      fs.utimesSync(lock,new Date(0),new Date(0))
    }
    if (scenario==='broken-unhook') {
      const cache=JSON.parse(read(h.cache('opencode')))
      cache.auth.type='API-key'
      fs.writeFileSync(h.cache('opencode'),JSON.stringify(cache))
    }
    const options = scenario==='upgrade' ? ['/LEAD=claude','/WORKERS=codex','/MODE=light'] : scenario==='explicit' ? ['/LEAD=claude','/WORKERS=codex,opencode',
      '/HLANG=ko','/MODE=full','/NODE='+process.execPath] : []
    const rc = run(setup,[...silent,'/LOG='+log,'/DIR='+dir,'/DATADIR='+h.data,...options])
    if (scenario==='busy' || scenario==='no-agents') {
      assert.notEqual(rc,0)
      assert.match(read(log),scenario==='busy' ? /ENOTEMPTY/ : /never been started|실행된 적이 없습니다/)
      for (const file of [ini,un,path.join(dir,'app','bin','harness.mjs')]) assert.ok(!fs.existsSync(file))
      if (fs.existsSync(h.md)) assert.doesNotMatch(read(h.md),/t3-harness:begin/)
      continue
    }
    assert.equal(rc,0)
    assert.match(read(ini),/lead=claude/)
    if (scenario==='upgrade') {
      const check=()=>{
        const {lead,workers,mode}=JSON.parse(read(path.join(h.data,'config.json')))
        assert.deepEqual({lead,workers,mode},{lead:'claude',workers:['codex'],mode:'light'})
      }
      check()
      assert.equal(run(setup,[...silent,'/DIR='+dir,'/DATADIR='+h.data]),0)
      check()
    } else if (scenario==='defaults') assert.match(read(ini),/workers=codex,opencode/)
    else if (options.length) assert.match(read(ini),/workers=codex,opencode\s+mode=full\s+lang=ko/)
    if (scenario==='broken-unhook') assert.match(read(ini),/workers=codex\s+mode=full/)
    assert.match(read(h.md),/t3-harness:begin/)
    console.log('CLAUDE.md block present')
    assert.equal(run(process.execPath,[path.join(dir,'app','bin','harness.mjs'),'doctor']),0)
  } finally {
    if (fs.existsSync(un)) {
      const broken=scenario==='broken-unhook'
      if (broken) fs.writeFileSync(h.settings,'{')
      const uninstallLog=path.join(h.home,'uninstall.log')
      assert.equal(run(un,[...silent,'/LOG='+uninstallLog]),0)
      if (broken) {
        assert.match(read(uninstallLog),/Automatic unhooking failed|자동 연결 해제에 실패/)
        assert.match(read(h.md),/t3-harness:begin/)
      } else assert.doesNotMatch(read(h.md),/t3-harness:begin/)
      assert.ok(fs.existsSync(ini))
      console.log(broken?'manual cleanup logged, data retained':'block removed, data retained')
    }
    cleanRegistry()
    console.log('registry clean')
    h.cleanup()
  }
}
