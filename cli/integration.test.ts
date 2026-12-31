import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test, { type TestContext } from 'node:test'

function fixture(t: TestContext) {
  const home = mkdtempSync(join(realpathSync(tmpdir()), "hook test's "))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const env = { HOME: home, PATH: process.env.PATH, CODEX_HOME: join(home, 'alternate') }
  const claude = join(home, '.claude/settings.json')
  const codex = join(env.CODEX_HOME, 'hooks.json')
  const root = join(home, '.agents/hooks')
  const dist = join(home, 'dist')
  cpSync(resolve('dist'), dist, { recursive: true })
  mkdirSync(join(home, '.claude'))
  mkdirSync(env.CODEX_HOME)
  const original = { theme: 'dark', hooks: { PreToolUse: [
    { matcher: 'Bash', hooks: [{ type: 'command', command: 'true' }] }
  ], Stop: [] } }
  writeFileSync(claude, JSON.stringify(original))
  const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'))
  function cli(args: string, status = 0) {
    const result = spawnSync(process.execPath, [join(dist, 'cli/main.js'), 'hooks', ...args.split(' ')],
      { env, cwd: home, encoding: 'utf8' })
    assert.equal(result.status, status, result.stdout + result.stderr)
    return result.stdout
  }
  function invoke(file: string, command: string, status: number) {
    const group = read(file).hooks.PreToolUse.at(-1)
    assert.equal(group.matcher, 'Bash')
    const input = JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: {command} })
    const result = spawnSync('sh', ['-c', group.hooks[0].command], { input, env, cwd: home, encoding: 'utf8' })
    assert.equal(result.status, status, result.stderr)
    if (status === 2) assert.match(result.stderr, /git-safety/)
  }
  const lock = () => read(join(root, '.hook-lock.json'))
  const runtime = (path: string) => join(root, 'snapshots', lock().current.hash, path)
  return { dist, lock, runtime, env, cli, read, invoke, root, original, claude, codex }
}

test('both registrations share a runner, preserve existing hooks and uninstall separately', t => {
  const { cli, read, invoke, root, original, claude, codex } = fixture(t)
  cli('install --agent all --dry-run')
  assert.deepEqual(read(claude), original)
  assert.ok(!existsSync(root) && !existsSync(codex))
  cli('install --agent all')
  assert.match(cli('install --agent all'), /0 changes/)
  assert.match(cli('list'), /git-safety/)
  cli('doctor')
  assert.equal(read(claude).hooks.PreToolUse.length, 2)
  for (const file of [claude, codex]) {
    invoke(file, 'git status', 0)
    invoke(file, 'git reset --hard', 2)
  }
  cli('uninstall --agent claude')
  assert.deepEqual(read(claude), original)
  invoke(codex, 'git clean -fd', 2)
  cli('uninstall --agent codex')
  assert.ok(!existsSync(codex))
  assert.equal(readdirSync(root, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).length, 0)
  cli('uninstall --agent all')
})

test('malformed second config prevents any edits', t => {
  const { cli, original, read, claude, codex, root } = fixture(t)
  writeFileSync(codex, '{')
  cli('install --agent all', 1)
  assert.deepEqual(read(claude), original)
  assert.ok(!existsSync(root))
})

test('rejects a symlink, changed config home and modified runtime', t => {
  const { cli, env, claude, codex, runtime } = fixture(t)
  symlinkSync(claude, codex)
  cli('install --agent all', 1)
  rmSync(codex)
  cli('install --agent all')
  const saved = env.CODEX_HOME
  env.CODEX_HOME = join(saved, 'other')
  cli('uninstall --agent all', 1)
  env.CODEX_HOME = saved
  writeFileSync(runtime('runner.js'), 'changed')
  cli('doctor', 1)
  cli('uninstall --agent all', 1)
})

test('hook import failures use the declared error policy', t => {
  const { cli, invoke, runtime, codex } = fixture(t)
  cli('install --agent codex')
  rmSync(runtime('hooks/git-safety/index.js'))
  invoke(codex, 'git status', 2)
  writeFileSync(runtime('registry.json'), JSON.stringify([{ name: 'git-safety', onError: 'allow' }]))
  invoke(codex, 'git status', 0)
  cli('doctor', 1)
})

test('a foreign launcher prevents installation', t => {
  const { cli, root, claude, read, original, codex } = fixture(t)
  mkdirSync(root, { recursive: true })
  const launcher = join(root, 'launch.mjs')
  writeFileSync(launcher, 'foreign')
  cli('install --agent all', 1)
  assert.equal(readFileSync(launcher, 'utf8'), 'foreign')
  assert.ok(!existsSync(codex))
  assert.deepEqual(read(claude), original)
})

test('update and rollback switch both agents without rewriting registrations', t => {
  const { cli, lock, dist, root, claude, codex, invoke } = fixture(t)
  mkdirSync(root, { recursive: true })
  symlinkSync(claude, join(root, 'unrelated'))
  cli('install --agent all')
  const before = lock()
  assert.equal(before.previous, null)
  const configs = () => [claude, codex].map(file => readFileSync(file, 'utf8'))
  const registered = configs()
  writeFileSync(join(dist, 'runner.js'), 'process.exit(0)\n')
  cli('update --dry-run')
  assert.deepEqual(lock(), before)
  assert.deepEqual(readdirSync(join(root, 'snapshots')), [before.current.hash])
  cli('update')
  const updated = lock()
  assert.notEqual(updated.current.hash, before.current.hash)
  assert.deepEqual(updated.previous, before.current)
  cli('doctor')
  cli('update')
  assert.deepEqual(lock(), updated)
  cli('rollback --dry-run')
  assert.deepEqual(lock(), updated)
  assert.deepEqual(configs(), registered)
  for (const file of [claude, codex]) invoke(file, 'git reset --hard', 0)
  cli('rollback')
  assert.deepEqual(lock().current, before.current)
  assert.deepEqual(configs(), registered)
  for (const file of [claude, codex]) invoke(file, 'git reset --hard', 2)
  cli('doctor')
})

test('a damaged previous snapshot blocks rollback', t => {
  const { cli, lock, runtime, dist } = fixture(t)
  cli('install --agent all')
  const oldRunner = runtime('runner.js')
  writeFileSync(join(dist, 'runner.js'), 'process.exit(0)\n')
  cli('update')
  const updated = lock()
  writeFileSync(oldRunner, 'changed')
  cli('doctor', 1)
  cli('rollback', 1)
  assert.deepEqual(lock(), updated)
})

test('preserves manual edits to registered hooks and unrelated settings', t => {
  const { cli, codex, read } = fixture(t)
  cli('install --agent codex')
  const config = read(codex)
  const hook = config.hooks.PreToolUse[0].hooks[0]
  hook.async = true
  writeFileSync(codex, JSON.stringify(config))
  cli('doctor', 1)
  cli('uninstall --agent codex', 1)
  assert.deepEqual(read(codex), config)
  delete hook.async
  config.hooks.Stop = []
  writeFileSync(codex, JSON.stringify(config))
  cli('uninstall --agent codex')
  assert.deepEqual(read(codex), { hooks: { Stop: [] } })
})

test('interrupted publication and config replacement are resumable', t => {
  const { cli, env, dist, root, read, claude, original, codex, lock } = fixture(t)
  const probe = join(dist, 'interrupt.mjs')
  writeFileSync(probe, `
    import fs from 'node:fs'
    import { syncBuiltinESMExports } from 'node:module'
    const rename = fs.renameSync
    fs.renameSync = (from, to) => {
      rename(from, to)
      if (to.endsWith(process.env.STOP_AT)) process.kill(process.pid, 'SIGKILL')
    }
    syncBuiltinESMExports()
  `)
  function interrupt(action: string, stop: string) {
    const result = spawnSync(process.execPath, ['--import', probe, join(dist, 'cli/main.js'), 'hooks', ...action.split(' ')],
      { env: { ...env, STOP_AT: stop }, encoding: 'utf8' })
    assert.equal(result.signal, 'SIGKILL', result.stderr)
  }
  interrupt('install --agent all', '/launch.mjs')
  assert.ok(!existsSync(join(root, '.hook-lock.json')))
  assert.deepEqual(read(claude), original)
  interrupt('install --agent all', '/settings.json')
  assert.ok(!existsSync(codex))
  cli('install --agent all')
  cli('doctor')
  assert.equal(read(claude).hooks.PreToolUse.length, 2)
  const before = lock()
  writeFileSync(join(dist, 'runner.js'), 'process.exitCode = 0\n')
  interrupt('update', '/.hook-lock.json')
  cli('update')
  assert.deepEqual(lock().previous, before.current)
  cli('rollback')
  interrupt('uninstall --agent all', '/settings.json')
  cli('uninstall --agent all')
  assert.deepEqual(read(claude), original)
  assert.ok(!existsSync(codex))
})

test('legacy installation is left untouched with a migration instruction', t => {
  const { cli, root, claude, original, read } = fixture(t)
  mkdirSync(root, { recursive: true })
  const old = join(root, '.installation.json')
  writeFileSync(old, '{}')
  cli('install --agent all', 1)
  assert.deepEqual(read(old), {})
  assert.deepEqual(read(claude), original)
})

test('rejects concurrent installers and linked configuration directories', t => {
  const { env, root, cli, claude, original, read } = fixture(t)
  mkdirSync(join(root, '..'), { recursive: true })
  const busy = join(root, '../.hook-installer')
  symlinkSync('pid-' + process.pid, busy)
  cli('install --agent all', 1)
  rmSync(busy)
  const alias = join(env.HOME, 'alias')
  symlinkSync(env.CODEX_HOME, alias)
  env.CODEX_HOME = alias
  cli('install --agent all', 1)
  assert.deepEqual(read(claude), original)
})

test('can finish the last uninstall after cleanup stopped before lock removal', t => {
  const { cli, runtime, root, codex } = fixture(t)
  cli('install --agent codex')
  rmSync(codex)
  rmSync(join(root, 'launch.mjs'))
  rmSync(runtime(''), { recursive: true })
  cli('uninstall --agent codex')
  assert.ok(!existsSync(join(root, '.hook-lock.json')))
})
