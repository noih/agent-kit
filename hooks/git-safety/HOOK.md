---
name: git-safety
description: Block destructive Git operations in shell commands.
event: PreToolUse
tools: [shell]
on_error: deny
---

Blocks force pushes (including leases, mirror pushes and explicit + refspecs),
hard resets, forced or interactive cleans, local branch deletion, and remote
deletion via push -d, --delete or :topic. Matching : and main:main are allowed. Use a dry run
to preview push or clean operations.

The scanner recognizes direct Git commands, common global options and shell
separators, control words (if, then, else, elif, while, until, do) and line
continuations outside single quotes. It consumes option values such as
branch --sort -committerdate. It approximates shell quoting and option parsing. Aliases, scripts,
nested shells, substitutions, redirections, comments, unusual wrappers and
configuration-dependent behavior such as clean.requireForce=false can cause
missed commands or false alarms.
