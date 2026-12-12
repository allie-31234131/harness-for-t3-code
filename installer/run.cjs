// Bridge Node UTF-8 output to Inno independently of the console code page.
const {spawnSync} = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const [output, cli, command, ...args] = process.argv.slice(2)
const check = output === '--check'
const undo = []

// Stage only package files. Inno records ownership in its normal [Files]
// pass after the CLI succeeds. Restore overwritten files on a failed repair.
function stage(source, target) {
  if (fs.statSync(source).isDirectory()) {
    const created = fs.mkdirSync(target, {recursive:true})
    if (created) undo.push(() => fs.rmdirSync(target))
    for (const name of fs.readdirSync(source)) stage(path.join(source,name), path.join(target,name))
    return
  }
  const previous = fs.existsSync(target) ? fs.readFileSync(target) : null
  undo.push(() => previous ? fs.writeFileSync(target, previous) : fs.rmSync(target,{force:true}))
  fs.copyFileSync(source, target)
}

let message = ''
try {
  let script = cli
  if (command === 'install') {
    const [app, data] = args.splice(2)
    for (const dir of [app,data]) {
      if (fs.mkdirSync(dir,{recursive:true})) undo.push(() => fs.rmdirSync(dir))
    }
    stage(path.join(__dirname,'app'),path.join(app,'app'))
    stage(__filename,path.join(app,'run.cjs'))
    stage(args[1],path.join(data,'wizard.ini'))
    script = path.join(app,'app','bin','harness.mjs')
  }
  const result = spawnSync(process.execPath, [script,command,...args], {
    encoding:'utf8', windowsHide:!check, stdio:check ? 'inherit' : 'pipe'
  })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
  message = (process.exitCode ? result.stderr : result.stdout) || ''
} catch (error) {
  message = error.message
  process.exitCode = 1
}
if (process.exitCode) {
  for (const restore of undo.reverse()) {
    try { restore() } catch (error) {
      if (error.code !== 'ENOTEMPTY') message += '\n' + error.message
    }
  }
}
if (check) {
  if (message) console.error(message)
  console.log('\nPress Enter to close.')
  process.stdin.once('data', () => process.stdin.pause())
} else fs.writeFileSync(output, '\uFEFF' + message, 'utf8')
