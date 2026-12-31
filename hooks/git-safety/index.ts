const tokens = /(?:[^\s;&|()'"\\]+|\\[\s\S]|"(?:[^"\\]|\\[\s\S])*"|'[^']*')+|[;&|()\n]/g
const separator = /^[;&|()\n]$/
const takesValue = /^(?:-C|-c|--git-dir|--work-tree|--namespace|--config-env|--super-prefix|--exec-path)$/

function inspect(words: string[]): string | undefined {
  let index = 0
  while (/^(?:\w+=.*|sudo|env|command|exec|time|!|\{|builtin|if|then|else|elif|while|until|do)$/.test(words[index])) index++
  if (words[index]?.split('/').pop() !== 'git') return
  index++
  while (words[index]?.startsWith('-')) {
    if (words[index] === '--version' || words[index] === '--help') return
    index += takesValue.test(words[index]) ? 2 : 1
  }
  const operation = words[index++]
  const valueOptions: Record<string, string[]> = {
    clean: ['--exclude', '-e'],
    push: ['--push-option', '--repo', '--receive-pack', '--exec', '-o'],
    branch: ['--sort', '--format', '--points-at', '--set-upstream-to', '-u'],
  }
  const values = Object.hasOwn(valueOptions, operation) ? valueOptions[operation] : []
  const options = new Set<string>()
  const positional: string[] = []
  let parsing = true
  for (; index < words.length; index++) {
    const word = words[index]
    if (parsing && word === '--') {
      parsing = false
    } else if (parsing && word.startsWith('--')) {
      if (values.includes(word)) {
        index++
        continue
      }
      options.add(word)
    } else if (parsing && /^-./.test(word)) {
      for (let i = 1; i < word.length; i++) {
        const flag = word[i]
        if (values.includes('-' + flag)) {
          if (i === word.length - 1) index++
          break
        }
        options.add('-' + flag)
      }
    } else {
      positional.push(word)
    }
  }
  if (options.has('--help') || options.has('-h')) return
  const force = options.has('-f') || options.has('--force')
  const dryRun = options.has('-n') || options.has('--dry-run')
  switch (operation) {
    case 'push':
      if (dryRun) return
      if (options.has('-d') || options.has('--delete') || positional.some(arg => /^:.+/.test(arg))) {
        return 'Push deletion can remove remote references.'
      }
      if (force || options.has('--mirror') || positional.some(arg => arg.startsWith('+')) ||
          [...options].some(arg => /^--force-with-lease(?:=|$)/.test(arg))) {
        return 'Force push can overwrite remote history.'
      }
      break
    case 'reset':
      if (options.has('--hard')) return 'Hard reset can discard local changes.'
      break
    case 'clean':
      if (!dryRun && (force || options.has('-i') || options.has('--interactive'))) {
        return 'Git clean can remove untracked files.'
      }
      break
    case 'branch':
      if (options.has('-D') || options.has('-d') || options.has('--delete')) {
        return 'Branch deletion can remove local references.'
      }
  }
}

export default function check({ command }: { command: string }): string | undefined {
  let words: string[] = []
  const logical = command.replace(/'[^']*'|"(?:[^"\\]|\\[\s\S])*"|\\[\s\S]/g, part =>
    part.startsWith("'") ? part : part.replace(/\\\\|\\\n/g, escape => escape.endsWith('\n') ? '' : escape))
  for (const token of logical.match(tokens) ?? []) {
    if (separator.test(token)) {
      const reason = inspect(words)
      if (reason) return reason
      words = []
    } else {
      words.push(token.replace(/'([^']*)'|"((?:[^"\\]|\\[\s\S])*)"|\\([\s\S])/g,
        (_, single, double, escaped) => single ?? double ?? escaped))
    }
  }
  return inspect(words)
}
