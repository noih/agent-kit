import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { commands, explicitHead } from './commands.ts'

function decision(...lines: string[]) {
  return commands(lines.map((line, i) => ({
    words: line.split(' '), separator: i + 1 < lines.length ? '&&' : '',
  })), process.cwd())?.decision
}

test('global options, nested commands and destructive flags', () => {
  for (const line of [
    'env /usr/bin/git -C dir -c color.ui=false push --dry-run',
    'git clean -n', 'git branch --sort -committerdate -rD name', 'git branch --delete name',
    'npm --workspace package publish', 'docker --context local compose -f file down -v',
    'kubectl -n default delete pod name', 'git remote rm $name',
  ]) assert.equal(decision(line), 'deny', line)
  for (const line of ['git branch --format -D', 'git branch -- -d', 'git status']) {
    assert.equal(decision(line), undefined, line)
  }
  for (const line of ['git remote rm origin', 'git stash drop', 'git restore -- .', 'docker system prune']) {
    assert.equal(decision(line), 'ask', line)
  }
})

test('only an isolated discard in a linked worktree skips confirmation', t => {
  const dir = mkdtempSync(join(tmpdir(), 'worktree-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const work = join(dir, 'work')
  const metadata = join(dir, '.git/worktrees/work')
  mkdirSync(work)
  mkdirSync(metadata, { recursive: true })
  const reset = { words: ['git', 'reset', '--hard'], separator: '' }
  assert.equal(commands([reset], work)?.decision, 'ask')
  writeFileSync(join(work, '.git'), 'gitdir: ' + metadata)
  writeFileSync(join(metadata, 'gitdir'), join(work, '.git'))
  assert.equal(commands([reset], work), undefined)
  assert.equal(commands([{ ...reset, separator: ';' }], work)?.decision, 'ask')
  assert.equal(commands([{ ...reset, words: ['git', '-C', '.', 'reset', '--hard'] }], work)?.decision, 'ask')
})

test('gh reads and explicit PR heads consume option values', () => {
  assert.equal(decision('gh -R owner/repo pr checks'), undefined)
  assert.equal(decision('gh api repos/owner/repo -X GET --paginate'), undefined)
  assert.equal(decision('gh api repos/owner/repo -f key=value'), 'deny')
  assert.equal(decision('gh pr create --title --head topic'), 'deny')
  assert.equal(decision('gh pr new -H owner:topic --draft'), undefined)
  assert.equal(decision('gh pr create --head topic --head='), 'deny')
  const text = new Set<number>()
  assert.ok(explicitHead(['--body=body', '-t', 'title', '--head=topic'], text))
  assert.deepEqual([...text], [0, 2])
})

test('merge file validation and deny precedence', () => {
  assert.equal(decision('gh pr -R owner/repo merge --squash -F body.md'), 'ask')
  assert.equal(decision('gh pr merge -sF$FILE'), 'deny')
  assert.equal(decision('build', 'gh pr merge --body-file=body.md'), 'deny')
  assert.equal(decision('gh pr merge', 'git push'), 'deny')
  assert.equal(decision('gh pr merge', 'gh api -X POST endpoint'), 'deny')
})
