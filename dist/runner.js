import { readFileSync } from 'node:fs'
import { isAbsolute } from 'node:path'





function matches(hook      , event       , agent       ) {
  if (hook.event !== event.hook_event_name) return false
  const pattern = new RegExp(hook.matcher)
  const aliases = agent === 'codex' && event.tool_name === 'apply_patch' ? ['Edit', 'Write'] : []
  return [event.tool_name, ...aliases].some(name => pattern.test(name))
}

async function decide(agent       , event       )                  {
  if (event.hook_event_name !== 'PreToolUse' || !isAbsolute(event.cwd) ||
      typeof event.tool_name !== 'string' || !event.tool_input ||
      typeof event.tool_input !== 'object' || Array.isArray(event.tool_input)) throw Error()
  const hooks         = JSON.parse(readFileSync(new URL('./registry.json', import.meta.url), 'utf8'))
  if (!Array.isArray(hooks) || !hooks.length) throw Error()
  let result
  let matched = false
  for (const hook of hooks) {
    const { name } = hook
    if (!/^[a-z][a-z0-9-]*$/.test(name) || !hook.matcher || !hook.event) throw Error()
    if (!matches(hook, event, agent)) continue
    matched = true
    try {
      const { default: check } = await import('./hooks/' + name + '/index.js')
      const next         = await check(event)
      if (next === undefined) continue
      if (!['allow', 'deny', 'ask'].includes(next.decision) || typeof next.reason !== 'string' || !next.reason) throw Error()
      const reason = name + ': ' + next.reason
      if (next.decision === 'deny') return { decision: 'deny', reason }
      if (!result || next.decision === 'ask') result = { decision: next.decision, reason }
    } catch {
      if (hook.onError !== 'allow') return { decision: 'deny', reason: name + ': check failed' }
      console.error(name + ': check failed, continuing as configured')
    }
  }
  if (!matched) throw Error()
  return result
}

function respond(agent       , result        ) {
  if (!result) return
  const unsupported = agent === 'codex' && result.decision === 'ask'
  const permissionDecision = unsupported ? 'deny' : result.decision
  const permissionDecisionReason = unsupported
    ? result.reason + ' This operation requires confirmation. Codex cannot prompt from PreToolUse.'
    : result.reason
  console.log(JSON.stringify({ hookSpecificOutput: {
    hookEventName: 'PreToolUse', permissionDecision, permissionDecisionReason
  } }))
}

try {
  const agent = process.argv[2]
  if (agent !== 'claude' && agent !== 'codex') throw Error()
  respond(agent, await decide(agent, JSON.parse(readFileSync(0, 'utf8'))))
} catch {
  console.error('Unable to verify tool input. Check the hook installation.')
  process.exitCode = 2
}
