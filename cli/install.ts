import { isDeepStrictEqual } from 'node:util'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { existsSync, mkdirSync, readFileSync, realpathSync, readlinkSync, symlinkSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { guard, packaged, publish, sha, stat, verify, type Snapshot } from './snapshots.ts'

type Agent = 'claude' | 'codex'
type Action = 'install' | 'uninstall' | 'list' | 'doctor' | 'update' | 'rollback'
const supported: Agent[] = ['claude', 'codex']

function replace(path: string, data: Buffer | null) {
  guard(path)
  if (!data) return rmSync(path, { force: true })
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const temporary = path + '.' + randomUUID()
  try {
    writeFileSync(temporary, data, { flag: 'wx', mode: 0o600 })
    renameSync(temporary, path)
  } finally {
    rmSync(temporary, { force: true })
  }
}

function object(value: unknown): asserts value is Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected a JSON object')
}

export function manage(action: Action, agents: Agent[], dryRun: boolean, source: string): boolean {
  if (process.platform === 'win32') throw Error('POSIX shell required')
  const home = realpathSync(homedir())
  const root = join(home, '.agents/hooks')
  if (dryRun || action === 'doctor' || action === 'list') return run(action, agents, dryRun, source, home, root)
  const busy = join(home, '.agents', '.hook-installer')
  guard(dirname(busy))
  mkdirSync(dirname(busy), { recursive: true, mode: 0o700 })
  if (stat(busy)?.isSymbolicLink()) {
    const owner = readlinkSync(busy)
    if (/^pid-[1-9][0-9]*$/.test(owner)) {
      try {
        process.kill(Number(owner.slice(4)), 0)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ESRCH' && readlinkSync(busy) === owner)
          unlinkSync(busy)
      }
    }
  }
  if (stat(busy)) throw Error('Another hook installer may be running: ' + busy)
  const owner = 'pid-' + process.pid
  symlinkSync(owner, busy)
  try {
    return run(action, agents, dryRun, source, home, root)
  } finally {
    if (readlinkSync(busy) === owner) unlinkSync(busy)
  }
}

type Hook = { name: string, event?: string, matcher?: string }

function registry(dir: string): Hook[] {
  return JSON.parse(readFileSync(join(dir, 'registry.json'), 'utf8'))
}

function matcher(hooks: Hook[], agent: Agent) {
  if (hooks.every(hook => !hook.event && !hook.matcher)) return 'Bash'
  const patterns = hooks.map(hook => {
    if (hook.event !== 'PreToolUse' || !hook.matcher) throw Error('Invalid hook registration')
    return hook.matcher
  })
  if (agent === 'claude') return patterns.join('|')
  const tools = ['Bash', 'apply_patch'].filter(tool => patterns.some(pattern => {
    const regex = new RegExp(pattern)
    return regex.test(tool) || (tool === 'apply_patch' && (regex.test('Edit') || regex.test('Write')))
  }))
  if (!tools.length) throw Error('No compatible Codex tools')
  return '^(' + tools.join('|') + ')$'
}

function run(action: Action, agents: Agent[], dryRun: boolean, source: string, home: string, root: string) {
  const manifest = join(root, '.hook-lock.json')
  const launcher = join(root, 'launch.mjs')
  const installing = action === 'install'
  const editing = installing || action === 'uninstall'
  const switching = action === 'update' || action === 'rollback'
  guard(manifest)
  guard(launcher)
  if (stat(join(root, '.installation.json')))
    throw Error('Legacy installation found. Uninstall with the original CLI before installing this build.')
  const prior = stat(manifest) ? readFileSync(manifest) : null
  const state = prior ? JSON.parse(prior.toString()) : { agents: [], paths: {}, originals: {} }
  object(state)
  object(state.paths)
  object(state.originals)
  const originals = { ...state.originals }
  const paths = { ...state.paths }
  if (!Array.isArray(state.agents) || state.agents.some((a: Agent) => !supported.includes(a)))
    throw new Error('Invalid installation manifest')
  const active = new Set<Agent>(state.agents)
  const targets = new Set(agents.length ? agents : active)
  if (!prior && !installing) {
    console.log('No hooks installed')
    return action === 'list' || action === 'uninstall'
  }
  const stub = readFileSync(join(source, 'launch.mjs'))
  const installed = stat(launcher) ? readFileSync(launcher) : null
  if (installed && sha(installed) !== (prior ? state.launcher : sha(stub)))
    throw Error('Foreign or modified launcher')
  if (prior && !installed && !editing) throw Error('Missing launcher. Run install to repair.')
  if (prior && sha(stub) !== state.launcher)
    throw Error('Launcher changed. Uninstall with the previous CLI before reinstalling.')
  let current: Snapshot = prior ? state.current : packaged(source)
  let previous: Snapshot | null = state.previous ?? null
  const removingAll = action === 'uninstall' && [...active].every(agent => targets.has(agent))
  function check(snapshot: Snapshot) {
    if (removingAll && /^[a-f0-9]{64}$/.test(snapshot.hash) &&
        !stat(join(root, 'snapshots', snapshot.hash))) return null
    return verify(root, snapshot)
  }
  const dir = prior ? check(current) : null
  const priorDir = previous ? check(previous) : null
  if (action === 'rollback') {
    if (!previous) throw Error('No previous snapshot')
    const restored = previous
    previous = current
    current = restored
  }
  if (action === 'update') {
    const candidate = packaged(source)
    if (candidate.hash !== current.hash) {
      previous = current
      current = candidate
    }
  }
  if (!editing && !switching) {
    console.log('Current', current.hash, current.commit ?? '', current.installedAt)
    if (previous) console.log('Previous', previous.hash, previous.commit ?? '', previous.installedAt)
  }
  const before = dir ? registry(dir) : registry(source)
  const after = action === 'rollback' && priorDir ? registry(priorDir)
    : action === 'update' ? registry(source) : before
  const hooks = before.map(hook => hook.name).join(', ')
  let healthy = true
  const registrations = new Map<string, Buffer | null>()
  const originalsByPath = new Map<string, Buffer | null>()
  for (const agent of targets) {
    const base = agent === 'claude'
      ? process.env.CLAUDE_CONFIG_DIR || join(home, '.claude')
      : process.env.CODEX_HOME || join(home, '.codex')
    if (stat(resolve(base))?.isSymbolicLink()) throw Error('Refusing linked config directory: ' + base)
    const path = join(existsSync(base) ? realpathSync(base) : resolve(base),
      agent === 'claude' ? 'settings.json' : 'hooks.json')
    if (active.has(agent) && paths[agent] !== path)
      throw Error('Restore the original config directory for ' + agent)
    guard(path)
    const bytes = stat(path) ? readFileSync(path) : null
    originalsByPath.set(path, bytes)
    const config = bytes ? JSON.parse(bytes.toString()) : {}
    object(config)
    if (installing && !active.has(agent)) {
      originals[agent] = !existsSync(path) ? 'missing' : config.hooks === undefined
        ? 'no-hooks' : config.hooks?.PreToolUse === undefined ? 'no-event' : 'existing'
    }
    if (config.hooks === undefined) config.hooks = {}
    object(config.hooks)
    const groups = config.hooks.PreToolUse === undefined ? [] : config.hooks.PreToolUse
    if (!Array.isArray(groups)) throw new Error(`Invalid PreToolUse in ${path}`)
    const runner = launcher.replaceAll("'", "'\\''")
    const command = `node '${runner}' ${agent}`
    const entry = { type: 'command', command }
    const group = { matcher: matcher(after, agent), hooks: [entry] }
    const existing = { matcher: matcher(before, agent), hooks: [entry] }
    const matches = groups.filter(item => {
      object(item)
      if (!Array.isArray(item.hooks)) throw new Error(`Invalid hooks in ${path}`)
      return item.hooks.some((hook: any) => hook?.command === command)
    })
    const registered = matches.length === 1 && isDeepStrictEqual(matches[0], group)
    if (switching && !registered && matches.length === 1 && isDeepStrictEqual(matches[0], existing)) {
      config.hooks.PreToolUse = groups.map(item => item === matches[0] ? group : item)
      registrations.set(path, Buffer.from(JSON.stringify(config, null, 2) + '\n'))
      continue
    }
    if (!editing) {
      const ok = registered && active.has(agent)
      console.log(`${hooks} (${agent}): ${ok ? 'installed' : 'missing or inconsistent registration'}`)
      healthy &&= ok
      continue
    }
    if (matches.length && (!active.has(agent) || !registered))
      throw new Error(`Conflicting registration in ${path}`)
    if (installing) {
      active.add(agent)
      paths[agent] = path
    } else {
      active.delete(agent)
      delete paths[agent]
    }
    const original = originals[agent]
    if (!installing) delete originals[agent]
    if (registered === installing) continue
    config.hooks.PreToolUse = installing ? [...groups, group] : groups.filter(item => item !== matches[0])
    if (!installing && original !== 'existing' && !config.hooks.PreToolUse.length) {
      delete config.hooks.PreToolUse
      if (original !== 'no-event' && !Object.keys(config.hooks).length) delete config.hooks
    }
    const remove = !installing && original === 'missing' && !Object.keys(config).length
    registrations.set(path, remove ? null : Buffer.from(JSON.stringify(config, null, 2) + '\n'))
  }
  if (!editing && !switching) {
    if (action === 'doctor') console.log('Review and trust hooks in your agent settings.')
    return healthy
  }
  if (!healthy) throw Error('Repair registrations with install before switching.')
  const next = active.size ? Buffer.from(JSON.stringify({
    agents: [...active], paths, originals, launcher: sha(stub), current, previous
  })) : null
  const changes = new Map<string, Buffer | null>()
  if (active.size && !installed) changes.set(launcher, stub)
  if (!installing) for (const [path, data] of registrations) changes.set(path, data)
  if (next && !isDeepStrictEqual(prior, next)) changes.set(manifest, next)
  if (installing) for (const [path, data] of registrations) changes.set(path, data)
  if (!active.size && installed) changes.set(launcher, null)
  if (!active.size) changes.set(manifest, null)
  console.log(`${dryRun ? 'dry-run ' : ''}${action} ${[...targets].join(', ')}: ${changes.size} changes`)
  const staging = active.size && current.hash !== state.current?.hash && action !== 'rollback'
  if (staging || action === 'rollback') console.log('Snapshot', current.hash)
  if (dryRun) {
    if (staging) {
      const target = join(root, 'snapshots', current.hash)
      guard(target)
      if (stat(target)) verify(root, current)
    }
    for (const [file, data] of changes) console.log(data ? 'write' : 'remove', file)
    return true
  }

  const undo: (() => void)[] = []
  try {
    if (staging) publish(root, current, source)
    originalsByPath.set(manifest, prior)
    originalsByPath.set(launcher, installed)
    for (const [path, data] of changes) {
      const old = originalsByPath.get(path) ?? null
      guard(path)
      if (!isDeepStrictEqual(old, stat(path) ? readFileSync(path) : null))
        throw Error('File changed during installation: ' + path)
      if (old && registrations.has(path))
        writeFileSync(path + '.' + randomUUID() + '.bak', old, { flag: 'wx', mode: 0o600 })
      if (path === manifest && !data) continue
      replace(path, data)
      undo.push(() => {
        if (isDeepStrictEqual(data, stat(path) ? readFileSync(path) : null)) replace(path, old)
      })
    }
  } catch (error) {
    for (const revert of undo.reverse()) revert()
    throw error
  }
  for (const snapshot of [state.current, state.previous]) {
    if (!snapshot || (active.size && (snapshot.hash === current.hash || snapshot.hash === previous?.hash))) continue
    const folder = check(snapshot)
    if (folder) {
      const removed = join(dirname(folder), '.removed-' + randomUUID())
      renameSync(folder, removed)
      rmSync(removed, { recursive: true })
    }
  }
  if (!active.size) replace(manifest, null)
  if ((installing || (switching && registrations.size)) && targets.has('codex')) console.log('Review and trust the hook in Codex /hooks.')
  return true
}
