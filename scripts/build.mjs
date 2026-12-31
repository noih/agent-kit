import { stripTypeScriptTypes } from 'node:module'
import { existsSync, readdirSync, readFileSync, mkdirSync, writeFileSync, chmodSync } from 'node:fs'
import { dirname } from 'node:path'

const checking = process.argv.includes('--check')
const outputs = new Map()
function compile(file, output = file) {
  const source = readFileSync(file + '.ts', 'utf8')
  outputs.set(output + '.js', stripTypeScriptTypes(source).replace(/[ \t]+$/gm, '').replace(/(from '[^']+)\.ts'/g, "$1.js'"))
}
outputs.set('launch.mjs', readFileSync('cli/launch.mjs', 'utf8'))
const registry = []
for (const name of readdirSync('hooks').sort()) {
  if (!/^[a-z][a-z0-9-]*$/.test(name)) throw Error('Invalid hook name: ' + name)
  const dir = 'hooks/' + name
  const doc = readFileSync(dir + '/HOOK.md', 'utf8').replaceAll('\r\n', '\n')
  const header = /^---\n([\s\S]+?)\n---(?:\n|$)/.exec(doc)?.[1]
  if (!header) throw Error('Missing frontmatter: ' + name)
  const fields = new Map()
  for (const line of header.split('\n')) {
    const match = /^(name|description|event|matcher|on_error):\s*(.+)$/.exec(line)
    if (!match || fields.has(match[1])) throw Error('Invalid field: ' + line)
    fields.set(match[1], match[2].trim())
  }
  const onError = fields.get('on_error') ?? 'deny'
  if (fields.get('name') !== name || !fields.get('description') ||
      fields.get('event') !== 'PreToolUse' || !fields.get('matcher') ||
      !['deny', 'allow'].includes(onError)) throw Error('Invalid hook metadata: ' + name)
  const matcher = fields.get('matcher')
  new RegExp(matcher)
  for (const file of readdirSync(dir).sort()) {
    if (file.endsWith('.ts') && !file.endsWith('.test.ts')) compile(dir + '/' + file.slice(0, -3))
  }
  registry.push({name, event: fields.get('event'), matcher, onError})
}
if (!registry.length) throw Error('No hooks found')
outputs.set('registry.json', JSON.stringify(registry, null, 2) + '\n')
outputs.set('package.json', '{"type":"module"}\n')
for (const file of ['cli/install', 'cli/snapshots', 'cli/main']) compile(file)
compile('cli/runner', 'runner')
if (existsSync('dist')) {
  for (const file of readdirSync('dist', { recursive: true, withFileTypes: true })) {
    if (file.isDirectory()) continue
    const path = file.parentPath + '/' + file.name
    if (!outputs.has(path.slice('dist/'.length))) throw Error('Unexpected build artifact: ' + path)
  }
}
for (const [path, data] of outputs) {
  const target = 'dist/' + path
  if (checking) {
    if (readFileSync(target, 'utf8') !== data) throw Error('Run npm run build: ' + target)
  } else {
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, data)
  }
}
if (!checking) chmodSync('dist/cli/main.js', 0o755)
