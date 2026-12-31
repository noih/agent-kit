import assert from 'node:assert/strict'
import { test } from 'node:test'
import check from './index.ts'

function shell(command: string) {
  return check({ hook_event_name: 'PreToolUse', tool_name: 'Bash', cwd: process.cwd(), tool_input: { command } })?.decision
}

test('literal arguments and metadata lookups do not perform operations', () => {
  for (const line of [
    'git status --short -- .env', 'git check-ignore .env.local', 'git ls-files .env',
    'git log --grep="git push"', 'git commit -m "fix; git clean -fd"', 'rg -n "git push" docs',
    'gh pr create --head topic --title "git push" --body "Avoid sudo"', 'git push --help',
    'which gh', 'echo "git push"', 'git branch --sort -committerdate', 'git branch -- -D',
  ]) assert.equal(shell(line), undefined, line)
})

test('compound commands, dynamic operands and shell control words remain checked', () => {
  for (const line of [
    'if true; then git clean -n; fi', 'while true; do git push -d origin topic; done',
    'git status\ngit branch --delete topic', 'git stash clear && git push', 'git push --dry-run',
    'git push --force-with-lease', 'git push origin :topic', 'git push origin +HEAD:main',
    'git push --mirror', 'git -C src branch -D topic', 'echo "git push" | sh',
    'echo "$(git push)"', 'rg "sudo" .env', 'grep -- pattern --file=.env README',
    'git commit -m "$(git push)"', 'git diff -- .env', 'cat .ssh/config', 'rm "unterminated',
    "echo \"it's\"; git pu\\\nsh --force",
  ]) assert.equal(shell(line), 'deny', line)
})

test('temporary exceptions apply to explicit descendants and direct removal only', () => {
  for (const line of [
    'rm ~/tmp/job', 'rm ~/.tmp/job', 'rm "$HOME/tmp/job 1"', 'rm ${HOME}/.tmp/job',
    'rm -rf /tmp/job', 'rm /var/tmp/job', 'rm file >/dev/null 2>&1', 'rm file 2>/dev/null',
    'cd src && rm file', 'pwd && rm build', 'git rm -- file',
  ]) assert.equal(shell(line), undefined, line)
  for (const line of [
    'rm ~/tmp', 'rm ~/.tmp', 'rm /tmp', 'rm /var/tmp', 'rm /tmp/*', 'rm /tmp/.env',
    'rm /tmp/../elsewhere', 'rm "~/tmp/file"', "rm '$HOME/tmp/file'", 'rm /tmp/$name',
    'git rm /tmp/job', 'git -C /tmp rm file', 'rm file > out', 'rm file ">" /dev/null',
    'unknown && rm file', 'rm ..',
  ]) assert.equal(shell(line), 'deny', line)
})

test('directory arguments and shell expansions cannot mask a removal', () => {
  for (const line of [
    'git -C remote rm ../outside', 'rm "$HO"ME/tmp/file', 'rm "$TMP"DIR/file',
    'rm "$(cat <<\'END\'\n../outside\nEND\n)"', 'eval "rm\t../outside"',
  ]) assert.equal(shell(line), 'deny', line)
  assert.equal(shell('git -C sub remote rm origin'), 'ask')
})
