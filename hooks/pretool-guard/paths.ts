import { readdirSync, lstatSync, readlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, matchesGlob, relative, resolve, sep } from 'node:path'
import { spawnSync } from 'node:child_process'
import { afterOptions } from './options.ts'
import { ask, deny, type Event, type Segment, type Result } from './types.ts'

const credentials = /(?:^|\/)(?:\.ssh|\.gnupg|\.gpg|\.aws|\.azure|\.kube|\.config\/(?:gcloud|firebase|gh)|\.docker|\.terraform\.d|\.password-store|\.npmrc|\.pypirc|\.netrc|\.git-credentials|\.vault-token|\.bash_history|\.zsh_history|\.node_repl_history)(?:\/|$)|(?:^|\/)(?:id_(?:rsa|ed25519)[^/]*|\.env(?:\.(?!(?:example|sample|template)$).*)?)$|\.(?:pem|key)$/i

function absolute(word: string, cwd: string) {
  const path = word.replace(/^(?:\$HOME|\$\{HOME\}|~)(?=\/|$)/, () => homedir())
  return fromParent(path, cwd)
}

function destination(path: string, depth = 0): string {
  if (depth > 40) throw Error('Too many symbolic links')
  let current = '/'
  for (const part of path.split('/')) {
    if (!part || part === '.') continue
    current = join(current, part)
    if (lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink()) {
      current = destination(fromParent(readlinkSync(current), dirname(current)), depth + 1)
    }
  }
  return current
}

function fromParent(target: string, parent: string) {
  return isAbsolute(target) ? target : parent + '/' + target
}

export function sensitive(word: string, cwd: string) {
  const path = absolute(word, cwd)
  return credentials.test(path.replaceAll('\\', '/')) || credentials.test(resolve(path)) ||
    (word.length < 1024 && !word.includes('\n') && credentials.test(destination(path)))
}

export function files({tool_name, tool_input, cwd}: Event): Result {
  const blocked = deny('Sensitive file or credential directory.')
  const paths = ['file_path', 'path', 'notebook_path'].filter(key => key in tool_input)
  if (!paths.length && /^(Read|Write|Edit|MultiEdit|View|NotebookEdit)$/.test(tool_name)) return deny('Missing file path.')
  for (const key of paths) {
    const path = tool_input[key]
    if (typeof path !== 'string' || !path || sensitive(path, cwd)) return blocked
  }
  const pattern = tool_name === 'Glob' ? tool_input.pattern : tool_input.glob
  if (pattern !== undefined && (typeof pattern !== 'string' || credentials.test(pattern))) return blocked
  if (/^apply_?patch$/i.test(tool_name)) {
    const patch = tool_input.command
    if (typeof patch !== 'string' || !/^\*\*\* (?:Add File|Update File|Delete File):/m.test(patch)) return deny('Missing patch.')
    for (const line of patch.split(/\r?\n/)) {
      const match = /^\*\*\* (?:Add File|Delete File|Update File|Move to):\s*(.*)/.exec(line.trim())
      if (match && (!match[1] || sensitive(match[1], cwd))) return blocked
    }
  }
}

function inside(base: string, path: string) {
  const child = relative(base, path)
  return child !== '' && child !== '..' && !child.startsWith('..' + sep) && !isAbsolute(child)
}

const wildcard = /[*?\[]/
export function localPath(word: string, base: string, directory = false) {
  if (!word || word.length >= 1024 || /^[~:]/.test(word) || /[$\x60{}\n\r\\]/.test(word) || word.split('/').includes('..')) return false
  const path = resolve(base, word)
  if (!inside(base, path) || wildcard.test(dirname(path)) || !inside(base, destination(path)) || sensitive(word, base)) return false
  if (!wildcard.test(basename(path))) return true
  if (directory || path.includes('**')) return false
  const parent = dirname(path)
  if (!lstatSync(parent, { throwIfNoEntry: false })) return true
  return readdirSync(parent).every(name => {
    if (!matchesGlob('x' + name, 'x' + basename(path))) return true
    const item = join(parent, name)
    return inside(base, destination(item)) && !sensitive(item, base)
  })
}

function temporaryRoots() {
  const roots = new Map<string, string>()
  const names = ['/tmp', '/var/tmp']
  if (process.platform === 'darwin') {
    const result = spawnSync('/usr/bin/getconf', ['DARWIN_USER_TEMP_DIR'], { encoding: 'utf8', timeout: 2000 })
    const temp = result.status === 0 ? result.stdout.trim() : ''
    if (/^\/var\/folders\/[\w-]+\/[\w-]+\/T\/?$/.test(temp)) names.push(resolve(temp))
  }
  for (const name of names) {
    const target = process.platform === 'darwin' ? '/private' + name : name
    roots.set(name, target).set(target, target)
  }
  for (const name of ['tmp', '.tmp']) {
    const path = join(homedir(), name)
    roots.set(path, path)
  }
  return roots
}

function direct(word: string, base: string, roots: Map<string, string>) {
  const prefix = /^(?:\$TMPDIR(?=\/|$)|\$\{TMPDIR\})/.exec(word)
  if (prefix) {
    const temp = process.env.TMPDIR
    if (!temp || !roots.has(temp.replace(/\/+$/, ''))) return false
    word = temp + word.slice(prefix[0].length)
  }
  const path = absolute(word, base)
  const target = destination(path)
  if (roots.has(resolve(path)) || roots.has(target) || target === base || inside(target, base)) return false
  if (!roots.has(base) && localPath(word, base)) return true
  if (word.length >= 1024 || path.split('/').includes('..') || /^~(?!\/)/.test(word) || /[*?\[$\x60{}\n\r\\]/.test(path)) return false
  for (const [root, real] of roots) {
    if (inside(root, path) && inside(real, target)) return !sensitive(path, base)
  }
  return false
}

function gitBase(options: string[], base: string) {
  const args = options.values()
  for (const opt of args) {
    if (opt === '-C') {
      const dir = args.next().value
      if (dir === undefined || (dir && dir !== '.' && !localPath(dir, base, true))) return
      base = destination(resolve(base, dir))
    } else if (opt === '-c') {
      if (!args.next().value?.toLowerCase().startsWith('color.')) return
    } else if (!['--no-pager', '--literal-pathspecs', '--no-optional-locks'].includes(opt)) return
  }
  return base
}

export function removals(segments: Segment[], cwd: string): Result {
  let base: string | undefined = destination(cwd)
  let prompt: Result
  let roots: Map<string, string> | undefined
  const blocked = deny('Use explicit local paths or, for direct rm, an approved temporary directory.')
  for (const { words, separator } of segments) {
    if (!words.length) continue
    const [exe, arg] = words
    const program = basename(exe)
    if (exe === 'cd' && base && words.length === 2 && separator.trim() === '&&' &&
        (arg === '.' || (!arg.startsWith('-') && localPath(arg, base, true)))) {
      base = destination(resolve(base, arg))
      continue
    }
    const offset = words.findIndex(word => basename(word) === 'rm')
    if (offset < 0) {
      if (!/^(?:\/bin\/)?(?:pwd|test|ls)$/.test(exe) || words.some(w => /[$\x60<>]/.test(w))) base = undefined
      continue
    }
    if (words.some(w => /^[;&|()\n<>]*[<>][;&|()\n<>]*$/.test(w))) return blocked
    if (program === 'hc' && arg === 'machine' && offset === 2) {
      if (words.length !== 4 || !/^\w[\w./-]*$/.test(words[3])) return blocked
      prompt = ask('Confirm removing this machine.')
      base = undefined
      continue
    }
    const git = program === 'git'
    if ((git && offset === afterOptions(words, 1, 'git') + 1 && words[offset - 1] === 'remote') || ['docker', 'npm', 'pnpm', 'yarn'].includes(program)) {
      base = undefined
      continue
    }
    if (!base || (program !== 'rm' && !(git && words[offset] === 'rm'))) return blocked
    const target = git ? gitBase(words.slice(1, offset), base) : base
    if (!target) return blocked
    let options = true
    for (const word of words.slice(offset + 1)) {
      if (options && word === '--') options = false
      else if (options && word.startsWith('-') && word !== '-') {
        if (!/^(-[a-zA-Z]+|--(?:cached|dry-run|force|quiet|ignore-unmatch|sparse|interactive|verbose))$/.test(word)) return blocked
      } else if (!(git ? localPath(word, target) : direct(word, target, roots ??= temporaryRoots()))) return blocked
    }
  }
  return prompt
}
