import assert from 'node:assert/strict'
import test from 'node:test'
import check from './index.ts'

test('denies destructive Git commands', () => {
  for (const command of [
    'if git push -f; then true; fi',
    'if true; then git clean -f; else git reset --hard; fi',
    'if false; then true; elif git push --force; then true; fi',
    'if false; then true; else git branch -D topic; fi',
    'while git clean -f; do true; done',
    'until git reset --hard; do true; done',
    'while true; do git push -d origin topic; done',
    "echo \"it's\"; git pu\\\nsh --force",
    'git branch --sort -committerdate -D topic',
    'git push -d origin topic',
    'git push --delete origin topic',
    'git push origin :topic',
    'git push -f origin main',
    'git push --force',
    'git clean -f -e.env',
    'git push -f -oci.skip=on',
    'git push -f --push-option -n',
    'git \\\nreset --hard',
    'git push --force-with-lease=main',
    'git push origin +HEAD:main',
    'git push --mirror',
    'cd repo && /usr/bin/git -C "my repo" reset --hard HEAD',
    'GIT_DIR=x git -c color.ui=false clean -fdx',
    'git status | cat; git branch -D topic',
    'git status\ngit branch --delete topic',
    'git branch -d topic',
    "git push '--force'",
  ]) assert.ok(check({ command }), command)
})

test('allows previews, ordinary operations and literal messages', () => {
  for (const command of [
    'git branch --sort -committerdate',
    'git branch --format -D',
    'git push --dry-run origin :topic',
    'git push -nd origin topic',
    'git push origin main:main :',
    'git push -o :topic origin main',
    'git clean -ndfx',
    'git push --dry-run --force',
    'git push -fn',
    'git push -ofoo=off origin HEAD',
    'git clean --exclude -f -n',
    'git push origin main',
    'git reset --soft HEAD',
    'git branch --list',
    'git branch -- -D',
    'echo git push --force',
    'git commit -m "fix; git clean -fd"',
    "echo 'x && git reset --hard'",
    'git log --grep="git branch -D"',
  ]) assert.equal(check({ command }), undefined, command)
})
