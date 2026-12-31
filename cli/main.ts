#!/usr/bin/env node
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { manage } from './install.ts'

const usage = 'hooks <install|update|rollback|list|doctor|uninstall> [--agent claude|codex|all] [--dry-run]'
const all = ['claude', 'codex'] as const
type Agent = typeof all[number]

async function select(action: string): Promise<Agent[]> {
  if (!process.stdin.isTTY) throw Error('Specify --agent claude, codex or all')
  const prompt = createInterface({ input: process.stdin, output: process.stdout })
  const chosen: Agent[] = []
  try {
    for (const agent of all) {
      const dir = agent === 'claude' ? process.env.CLAUDE_CONFIG_DIR : process.env.CODEX_HOME
      const found = existsSync(dir || join(homedir(), '.' + agent))
      const reply = await prompt.question(action + ' hooks for ' + agent +
        (found ? ' (config directory detected)' : '') + '? [y/N] ')
      if (/^y(es)?$/i.test(reply.trim())) chosen.push(agent)
    }
  } finally {
    prompt.close()
  }
  return chosen
}

async function main() {
  const [group, action, ...args] = process.argv.slice(2)
  if (!group || process.argv.slice(2).includes('--help')) return console.log(usage)
  if (group !== 'hooks' || (action !== 'install' && action !== 'uninstall' &&
      action !== 'update' && action !== 'rollback' && action !== 'list' && action !== 'doctor')) throw Error(usage)
  let agents: Agent[] = []
  let dry = false
  while (args.length) {
    const flag = args.shift()
    if (flag === '--dry-run') dry = true
    else if (flag === '--agent' && !agents.length) {
      const value = args.shift()
      if (value === 'all') agents = [...all]
      else if (value === 'claude' || value === 'codex') agents = [value]
      else throw Error(usage)
    } else throw Error(usage)
  }
  if ((action === 'update' || action === 'rollback') && agents.length)
    throw Error('The runtime is shared. Omit --agent.')
  if (action === 'install' || action === 'uninstall') {
    if (!agents.length) agents = await select(action)
    if (!agents.length) return
  }
  if (!manage(action, agents, dry, fileURLToPath(new URL('../', import.meta.url)))) process.exitCode = 1
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
