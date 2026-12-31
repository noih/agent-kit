import { createHash, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { lstatSync, readFileSync, readdirSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'

export type Hashes = Record<string, string>
export type Snapshot = { hash: string, files: Hashes, commit: string | null, installedAt: string }

export const sha = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex')
export const stat = (path: string) => lstatSync(path, { throwIfNoEntry: false })

export function guard(path: string) {
  for (let part = resolve(path); dirname(part) !== part; part = dirname(part)) {
    if (stat(part)?.isSymbolicLink()) throw Error('Refusing symlink: ' + part)
  }
}

function digest(files: Hashes) {
  return sha(JSON.stringify(Object.keys(files).sort().map(key => [key, files[key]])))
}

function revision(source: string) {
  const repo = resolve(source, '..')
  if (!stat(join(repo, 'package.json'))) return null
  const pkg = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'))
  if (/^[a-f0-9]{40}$/.test(pkg.gitHead)) return pkg.gitHead
  if (!stat(join(repo, '.git'))) return null
  try {
    const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore','pipe','ignore'] }).trim()
    if (!git('status', '--porcelain', '--', 'dist')) return git('rev-parse', 'HEAD')
  } catch {}
  return null
}

function collect(root: string, prefix: string, files: Hashes, packagedSource = false) {
  for (const entry of readdirSync(join(root, prefix), { withFileTypes: true })) {
    const key = join(prefix, entry.name)
    if (!prefix && packagedSource && !['hooks', 'registry.json', 'runner.js', 'package.json'].includes(key)) continue
    if (entry.isDirectory()) collect(root, key, files)
    else if (entry.isFile()) files[key] = sha(readFileSync(join(root, key)))
    else throw Error('Unsupported runtime entry: ' + key)
  }
}

export function packaged(source: string): Snapshot {
  const files: Hashes = Object.create(null)
  collect(resolve(source), '', files, true)
  for (const key of ['runner.js', 'registry.json', 'package.json'])
    if (!files[key]) throw Error('Incomplete package: ' + key)
  const registry = JSON.parse(readFileSync(join(source, 'registry.json'), 'utf8'))
  if (!Array.isArray(registry) || !registry.length || registry.some(hook =>
    !/^[a-z][a-z0-9-]*$/.test(hook.name) || !files['hooks/' + hook.name + '/index.js']))
    throw Error('Incomplete hook registry')
  return { hash: digest(files), files, commit: revision(source), installedAt: new Date().toISOString() }
}

export function verify(root: string, snapshot: Snapshot) {
  if (!/^[a-f0-9]{64}$/.test(snapshot.hash) || digest(snapshot.files) !== snapshot.hash)
    throw Error('Invalid snapshot record')
  const dir = join(root, 'snapshots', snapshot.hash)
  guard(dir)
  const actual: Hashes = Object.create(null)
  collect(dir, '', actual)
  if (digest(actual) !== snapshot.hash)
    throw Error('Modified snapshot: ' + dir)
  return dir
}

export function publish(root: string, snapshot: Snapshot, source: string) {
  const parent = join(root, 'snapshots')
  guard(parent)
  mkdirSync(parent, { recursive: true, mode: 0o700 })
  const target = join(parent, snapshot.hash)
  if (stat(target)) return verify(root, snapshot)
  const temp = join(parent, '.staging-' + randomUUID())
  mkdirSync(temp, { mode: 0o700 })
  try {
    for (const [key, expected] of Object.entries(snapshot.files)) {
      const bytes = readFileSync(join(source, key))
      if (sha(bytes) !== expected) throw Error('Package changed during installation')
      const path = join(temp, key)
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 })
    }
    renameSync(temp, target)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
  return target
}
