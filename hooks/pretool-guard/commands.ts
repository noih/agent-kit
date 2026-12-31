import { readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { ask, deny, type Result, type Segment } from './types.ts'
import { localPath, sensitive } from './paths.ts'
import { options, afterOptions } from './options.ts'

function normalize(words: string[]) {
  const tokens: string[] = []
  for (let i = 0; i < words.length;) {
    const word = words[i++]
    const program = basename(word)
    if (options.has(program) && (program !== 'compose' || tokens.at(-1) === 'docker')) {
      i = afterOptions(words, i, program)
    }
    tokens.push(word)
  }
  return tokens.join(' ')
}

const restricted = /\b(?:git\s+(?:push|clean)|sudo|mkfs|(?:npm|pnpm|yarn\s+npm)\s+publish|npm\s+(?:unpublish|deprecate)|docker\s+(?:push|volume\s+(?:rm|prune))|kubectl\s+(?:delete|drain|cordon)|gsutil\s+(?:rm|rb|acl|iam|defacl)|firebase\s+deploy)\b|^(?:\/\S*\/)?dd\s|\bdocker\s+compose\s+down\b.*\s(?:-v|--volumes)\b/
const confirmation = /\b(?:git\s+stash\s+(?:drop|clear)|kubectl\s+(?:apply|scale|rollout|exec|patch|set|edit)|docker\s+system\s+prune|gsutil\s+(?:cp|mv|rsync))\b/
const discard = /\bgit\s+(?:reset\s+--hard\b|(?:checkout|restore)\s+(?:--\s+)?\.(?:\s|$))/

function deletesBranch(args: string[]) {
  const values = ['--sort', '--format', '--points-at', '--set-upstream-to', '-u']
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--') break
    if (values.includes(arg)) i++
    else if (arg === '--delete' || /^-[^-u]*[dD]/.test(arg)) return true
  }
  return false
}

function linkedWorktree(cwd: string) {
  for (let dir = cwd; ; dir = dirname(dir)) {
    const marker = join(dir, '.git')
    try {
      if (!statSync(marker).isFile()) return false
      const target = /^gitdir: (.+)$/.exec(readFileSync(marker, 'utf8').trim())
      if (!target) return false
      const gitDir = resolve(dir, target[1])
      return gitDir.includes('/.git/worktrees/') && resolve(gitDir, readFileSync(join(gitDir, 'gitdir'), 'utf8').trim()) === marker
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || dirname(dir) === dir) return false
    }
  }
}

const prValues = new Set('-a --assignee --attach -B --base -b --body -F --body-file -l --label -m --milestone -p --project --recover -r --reviewer -T --template -t --title -R --repo --head -H'.split(' '))
const prFlags = new Set('-d --draft --dry-run -e --editor -f --fill --fill-first --fill-verbose --no-maintainer-edit -w --web'.split(' '))
const dynamic = /[*?\[$`{}]/

export function explicitHead(args: string[], text?: Set<number>): boolean {
  let head = ''
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (prFlags.has(arg)) continue
    const name = arg.split('=', 1)[0]
    if (!prValues.has(name)) return false
    const value = arg.includes('=') ? arg.slice(name.length + 1) : args[++i]
    if (value === undefined) return false
    if (name === '--head' || name === '-H') head = value
    if (['--title', '-t', '--body', '-b'].includes(name)) text?.add(i)
    if (['--attach', '-F', '--body-file', '-T', '--template'].includes(name) && dynamic.test(value)) return false
  }
  return /^\w[\w./:-]*$/.test(head)
}

const reads = new Set([
  'pr view', 'pr list', 'pr status', 'pr checks', 'pr diff', 'repo view', 'repo list',
  'run view', 'run list', 'run watch', 'workflow view', 'workflow list', 'release view',
  'release list', 'issue view', 'issue list', 'issue status', 'search code', 'search commits',
  'search issues', 'search prs', 'search repos',
])

function getRequest(args: string[]) {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '-X' || arg === '--method') {
      if (args[++i] !== 'GET') return false
    } else if (['--jq', '-q', '--template', '-t'].includes(arg)) {
      if (!args[++i]) return false
    } else if (/[$`]/.test(arg) || (arg.startsWith('-') &&
      !['--method=GET', '-XGET', '--paginate', '--slurp', '--silent', '-i', '--include'].includes(arg))) return false
  }
  return args.length > 0
}

function withoutRepo(args: string[]) {
  if (['-R', '--repo'].includes(args[0])) return args.slice(2)
  return args[0]?.startsWith('--repo=') ? args.slice(1) : args
}

function checkGh(args: string[], base?: string): Result {
  const [group, action, ...rest] = args
  if (args.length === 1 && ['--version', '--help', 'status'].includes(group)) return
  if (group === 'auth' && action === 'status' && (!rest.length ||
    (rest.length === 2 && ['-h', '--hostname'].includes(rest[0]) && /^[\w.-]+$/.test(rest[1])))) return
  if (reads.has(group + ' ' + action)) return
  if (group === 'api' && getRequest(args.slice(1))) return
  if (group === 'pr' && ['create', 'new'].includes(action) && explicitHead(rest)) return
  if (group === 'pr' && withoutRepo(args.slice(1))[0] === 'merge') {
    for (let i = 0; i < args.length; i++) {
      const flag = /^(?:--body-file|-[a-zA-Z]*?F)(=?)(.*)$/s.exec(args[i])
      if (!flag) continue
      const file = flag[1] || flag[2] ? flag[2] : args[i + 1]
      if (file !== '-' && (!file || !base || dynamic.test(file) || sensitive(file, base))) {
        return deny('Use an explicit, non-sensitive merge body file.')
      }
    }
    return ask('Confirm this pull request merge and its options.')
  }
  return deny('Use a read query, an explicit PR head, or a confirmed PR merge.')
}

export function commands(segments: Segment[], cwd: string): Result {
  let base: string | undefined = cwd
  let prompt: Result
  for (const { words, separator } of segments) {
    if (!words.length) continue
    const command = normalize(words)
    if (restricted.test(command)) return deny('Command restricted by the safety policy.')
    if (confirmation.test(command)) prompt = ask('Confirm this potentially destructive operation.')
    if ((discard.test(command) || /\bgit\s+reset\s+.*\s--hard\b/.test(command)) && (segments.length > 1 || separator || words[0] !== 'git' ||
      afterOptions(words, 1, 'git') !== 1 || !linkedWorktree(cwd))) {
      prompt = ask('Confirm discarding local changes.')
    }
    if (words[0] === 'cd' && base && words.length === 2 && separator === '&&' &&
      (words[1] === '.' || (!words[1].startsWith('-') && localPath(words[1], base, true)))) {
      base = resolve(base, words[1])
      continue
    }
    for (let i = 0; i < words.length; i++) {
      const program = basename(words[i])
      if (program === 'git') {
        const index = afterOptions(words, i + 1, 'git')
        const [action, ...args] = words.slice(index)
        if (action === 'branch' && deletesBranch(args)) return deny('Branch deletion can remove local references.')
        if (action === 'remote' && ['rm', 'remove'].includes(args[0])) {
          if (args.length !== 2 || !/^\w[\w./-]*$/.test(args[1])) return deny('Use a single explicit remote name.')
          prompt = ask('Confirm removing this remote.')
        }
      }
      if (program === 'gh') {
        if (words.some(word => /^[<>]+$/.test(word))) return deny('Use gh without redirection.')
        const result = checkGh(withoutRepo(words.slice(i + 1)), base)
        if (result?.decision === 'deny') return result
        if (result) prompt = result
      }
      if (/(?:\$\(|`|[;&|])\s*(?:\/\S*\/)?gh\s/.test(words[i]) ||
        (['-c', '-lc', 'eval'].includes(words[i - 1]) && /\bgh\s/.test(words[i]))) return deny('Use a direct gh command.')
    }
    if (!['pwd', 'test', 'ls', '/bin/ls', '/bin/pwd', '/bin/test'].includes(words[0]) ||
      words.some(word => /[$`<>]/.test(word))) base = undefined
  }
  return prompt
}
