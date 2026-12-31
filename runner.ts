import { readFileSync } from 'node:fs'

type Input = { hook_event_name?: string, tool_name?: string, tool_input?: { command?: string } }

function shell(input: Input) {
  if (input.hook_event_name !== 'PreToolUse' || input.tool_name !== 'Bash' ||
      typeof input.tool_input?.command !== 'string') throw Error('Invalid PreToolUse Bash payload')
  return { command: input.tool_input.command }
}

const adapters = { claude: shell, codex: shell }

async function run() {
  const agent = process.argv[2]
  if (agent !== 'claude' && agent !== 'codex') throw Error('Unknown agent')
  const context = adapters[agent](JSON.parse(readFileSync(0, 'utf8')))
  const hooks = JSON.parse(readFileSync(new URL('./registry.json', import.meta.url), 'utf8'))
  if (!Array.isArray(hooks) || !hooks.length) throw Error('Missing hook registry')
  for (const { name, onError } of hooks) {
    if (!/^[a-z][a-z0-9-]*$/.test(name)) throw Error('Invalid hook name')
    try {
      const { default: check } = await import('./hooks/' + name + '/index.js')
      const reason = await check(context)
      if (reason !== undefined) {
        if (typeof reason !== 'string' || !reason) throw Error('Invalid decision')
        return name + ': ' + reason
      }
    } catch {
      if (onError !== 'allow') return name + ': check failed'
      console.error(name + ': check failed, continuing as configured')
    }
  }
}

try {
  const denial = await run()
  if (denial) {
    console.error(denial)
    process.exitCode = 2
  }
} catch {
  console.error('Unable to verify shell command. Check the hook installation.')
  process.exitCode = 2
}
