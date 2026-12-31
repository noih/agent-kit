import { strict as assert } from 'node:assert'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { files, removals, sensitive } from './paths.ts'

test('file inputs and patch destinations protect credentials', () => {
  const check = (tool_name: string, tool_input: Record<string, unknown>) =>
    files({ hook_event_name: 'PreToolUse', tool_name, tool_input, cwd: process.cwd() })?.decision
  assert.equal(check('NotebookEdit', { notebook_path: '.aws/file' }), 'deny')
  assert.equal(check('Read', {}), 'deny')
  assert.equal(check('Glob', { pattern: '**/.env.local' }), 'deny')
  assert.equal(check('Write', { file_path: '.env.example' }), undefined)
  for (const action of ['Add File', 'Delete File', 'Update File', 'Move to']) {
    assert.equal(check('apply_patch', { command: `*** Begin Patch\n*** Update File: a\n*** ${action}: .env\n*** End Patch` }), 'deny')
  }
  assert.equal(check('apply_patch', { command: '*** Begin Patch\n*** Add File: a\n+.env\n*** End Patch' }), undefined)
})

test('removals require direct, bounded paths even through links and globs', t => {
  const root = mkdtempSync(join(tmpdir(), 'guard-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const cwd = join(root, 'repo')
  mkdirSync(join(cwd, 'sub'), { recursive: true })
  writeFileSync(join(cwd, 'sub', '.env'), '')
  symlinkSync('/etc', join(cwd, 'escape'))
  symlinkSync('.ssh', join(cwd, 'alias'))
  assert.ok(sensitive('alias/key', cwd))
  const check = (command: string) => removals(command.split(' && ').map(part => ({
    words: part.split(' '), separator: '&&'
  })), cwd)?.decision
  for (const command of ['rm -rf sub', 'git -C sub rm --cached -- file', 'cd sub && rm *.txt', 'rm /tmp/guard-file']) {
    assert.equal(check(command), undefined, command)
  }
  for (const command of ['rm .', 'rm ..', 'rm /tmp', 'rm /tmp/*', 'git rm /tmp/file', 'rm escape/file',
    'rm sub/*', 'git rm sub/*', 'rm a*', 'rm -- .env', 'rm $file', 'xargs rm', 'rm a > b', 'build && rm file', 'git -C escape rm file']) {
    assert.equal(check(command), 'deny', command)
  }
})
