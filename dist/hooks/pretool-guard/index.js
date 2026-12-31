import { resolve, dirname } from 'node:path'
import { realpathSync, existsSync } from 'node:fs'
import { commands, explicitHead } from './commands.js'
import { files, removals, sensitive } from './paths.js'
import { deny,                                       } from './types.js'

function parse(command        )            {
  const segments            = []
  let words           = []
  let quote = ''
  let token = ''
  let started = false
  let ambiguous = false
  let start = 0
  function endWord() {
    if (started) {
      if (/^[;&|()<>\n]+$/.test(token)) ambiguous = true
      const prefix = /^(?:\$(?:HOME|TMPDIR)(?=\/|$)|\$\{(?:HOME|TMPDIR)\}|~(?=\/|$))/.exec(token)?.[0]
      const raw = command.slice(start)
      if (prefix && !raw.startsWith(prefix) && !(prefix !== '~' && raw.startsWith('"' + prefix))) ambiguous = true
      words.push(token)
    }
    started = false
    token = ''
  }
  function endCommand(separator        ) {
    endWord()
    if (words.length) segments.push({ words, separator })
    words = []
  }
  for (let i = 0; i < command.length; i++) {
    if (!started) start = i
    const ch = command[i]
    if (ch === '\\' && quote !== "'") {
      const next = command[++i]
      if (!next) throw Error()
      if (next === '\n') continue
      if (quote && !/["$\\`]/.test(next)) token += '\\'
      if (!token && /[~$]/.test(next)) ambiguous = true
      token += next
    } else if (quote) {
      if (ch === quote) quote = ''
      else {
        if (!token && (ch === '~' || (ch === '$' && quote === "'"))) ambiguous = true
        token += ch
      }
    } else if (ch === '"' || ch === "'") quote = ch
    else if (ch === '>' && command[i + 1] === '&') {
      endWord()
      words.push('>&')
      i++
      continue
    } else if (/[;&|()\n]/.test(ch)) {
      const pair = command.slice(i, i + 2)
      if (pair === '&&' || pair === '||') {
        endCommand(pair)
        i++
      } else endCommand(ch)
      continue
    } else if (/[<>]/.test(ch)) {
      endWord()
      words.push(ch)
      continue
    } else if (/[ \t\r]/.test(ch)) {
      endWord()
      continue
    } else token += ch
    started = true
  }
  if (quote) throw Error()
  endCommand('')
  if (ambiguous && segments.some(s => s.words.some(w => /(?:^|\/)(?:rm|gh)$/.test(w)))) throw Error()
  return segments
}

function maskText(words          , cwd        ) {
  const raw = [...words]
  const [program, action] = words
  if (program === 'echo') words.fill('literal', 1)
  if (['rg','grep','ls'].includes(program)) {
    let i = 1
    while (i < words.length && /^-[niHhEFvrlwcsq]+$/.test(words[i])) i++
    if (words[i] === '--') i++
    else if (words[i]?.startsWith('-')) return
    if (i < words.length) words[i] = 'literal'
  }
  if (program === 'git' && ['log', 'commit'].includes(action)) {
    if (action === 'log' && words.includes('--')) words.fill('literal', words.indexOf('--') + 1)
    const flag = action === 'log' ? '--grep' : '--message'
    for (let i = 2; i < words.length && words[i] !== '--'; i++) {
      if (words[i].startsWith(flag + '=')) words[i] = flag + '=literal'
      else if ((words[i] === flag || (action === 'commit' && /^-[asvqn]*m$/.test(words[i]))) && i + 1 < words.length)
        words[++i] = 'literal'
    }
  }
  if (program === 'gh' && action === 'pr' && ['create', 'new'].includes(words[2])) {
    const text = new Set        ()
    if (explicitHead(words.slice(3), text)) {
      for (const index of text) words[index + 3] = (words[index + 3].match(/^(?:--title|--body|-t|-b)=/)?.[0] ?? '') + 'literal'
    }
  }
  for (let i = 0; i < words.length; i++) {
    if (raw[i] === words[i]) continue
    const value = raw[i].replace(/^(?:--message|--grep|--title|--body|-b|-t)=/, '')
    if (sensitive(value, cwd) || value.split(/\s+/).some(part => part.includes('/') && sensitive(part, cwd))) words[i] = raw[i]
  }
}

function prepare(segments           , cwd        ) {
  const indirect = segments.some(({ separator }) => ['|', '(', ')'].includes(separator))
  for (const { words } of segments) {
    if (words.slice(-3).join(' ') === '2 > /dev/null') words.splice(-3)
    else if (/(?:^|\/)(?:rm|hc)$/.test(words[0])) {
      if (words.slice(-5).join(' ') === '> /dev/null 2 >& 1') words.splice(-5)
      else if (words.slice(-2).join(' ') === '> /dev/null') words.splice(-2)
    }
    if (/(?:^|\/)hc$/.test(words[0]) && !words.some(w => /[<>]/.test(w))) {
      const subcommand = words[1] === '--json' ? 2 : 1
      if (words[subcommand] === 'rm') words[subcommand] = 'close-terminal'
    }
    if (!indirect && ((words[0] === 'git' && words[1] === 'commit') || (words[0] === 'gh' && words[1] === 'pr'))) {
      const text = [...words]
      maskText(text, cwd)
      for (let i = 0; i < words.length; i++) {
        if (words[i] === text[i]) continue
        const quoted = /^\$\(cat <<'([A-Za-z_]\w*)'\n([\s\S]*?)\n\1\n\)$/.exec(words[i])
        if (quoted && !quoted[2].split('\n').includes(quoted[1])) words[i] = 'literal'
      }
    }
    if (indirect || words.some(w => /[$`<>]/.test(w))) continue
    const line = words.join(' ')
    if (/^(?:(?:command -[vV]|which|type(?: -a)?|man|brew info) (?:rm|gh)|(?:git (?:push|clean)|docker volume rm|gh pr (?:create|merge)) --help)$/.test(line)) {
      words.splice(0, words.length, 'discovery')
      continue
    }
    if (words[0] === 'git' && ['check-ignore', 'ls-files', 'status'].includes(words[1])) {
      let i = words[1] === 'status' && ['-s', '--short'].includes(words[2]) ? 3 : 2
      if (words[i] === '--') i++
      if (words.slice(i).every(file => /^(?:[\w.-]+\/)*\.env(?:\.[\w.-]+)?$/.test(file) &&
        !file.split('/').includes('..') && !sensitive(dirname(file), cwd) &&
        (!existsSync(resolve(cwd, file)) || realpathSync(resolve(cwd, file)) === resolve(cwd, file)))) words.splice(i)
    }
    maskText(words, cwd)
  }
}

export default function check(event       )         {
  if (event.tool_name !== 'Bash') return files(event)
  const command = event.tool_input.command
  if (typeof command !== 'string' || !command.trim()) return deny('Expected a shell command.')
  let segments
  try {
    segments = parse(command)
  } catch {
    return deny('Ambiguous shell quoting or separators.')
  }
  prepare(segments, event.cwd)
  for (const { words } of segments) {
    for (const [i, word] of words.entries()) {
      const value = word.replace(/^(?:--?[\w-]+|\w+)=/, '')
      if (sensitive(value, event.cwd) || value.split(/\s+/).some(part => part.includes('/') && sensitive(part, event.cwd)))
        return deny('Sensitive file or credential directory.')
      if (/(?:\$\(|`|[;&|])\s*(?:\/\S*\/)?(?:rm|gh)\s/.test(word) ||
          (['-c', '-lc', 'eval'].includes(words[i - 1]) && /\b(?:rm|gh)\s/.test(word)))
        return deny('Use a direct command for safety checks.')
    }
  }
  const removal = removals(segments, event.cwd)
  const commandRule = commands(segments, event.cwd)
  return removal?.decision === 'deny' ? removal : commandRule ?? removal
}
