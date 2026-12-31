export type Result = { decision: 'ask' | 'deny' | 'allow', reason: string } | undefined
export type Event = {
  hook_event_name: 'PreToolUse'
  tool_name: string
  tool_input: Record<string, unknown>
  cwd: string
}
export type Segment = { words: string[], separator: string }

export function deny(reason: string) {
  return { decision: 'deny' as const, reason }
}

export function ask(reason: string) {
  return { decision: 'ask' as const, reason }
}
