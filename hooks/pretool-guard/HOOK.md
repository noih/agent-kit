---
name: pretool-guard
description: Check shell operations and sensitive paths before tool use.
event: PreToolUse
matcher: ^(Bash|Read|View|Write|Edit|MultiEdit|NotebookEdit|Grep|Glob)$
on_error: deny
---

The guard leaves ordinary requests to the agent's normal permission checks.

| Decision | Examples |
| --- | --- |
| Deny | Credential files, private keys, non-template environment files, Git push or clean (including previews), branch deletion, unsafe file removal, package publishing |
| Ask | Dropping stashes, discarding work in a primary checkout, merging pull requests, selected deployment operations |
| No decision | Status checks, reading ordinary source files, explicit removal of ordinary files within the working directory |

Claude Code prompts for **ask**. Codex blocks these requests because its pre-tool hook cannot prompt. A denial takes priority over a prompt in a compound command.

Direct `rm` also accepts explicit children of the system temporary directories, the current user's macOS temporary directory, and the home directory's `tmp` and `.tmp` folders. The guard checks both the written path and its resolved destination. A temporary root itself, a parent of the working directory, and wildcard paths outside the working directory stay blocked. `git rm` has no temporary-directory exception.

Claude Code checks the tools in the matcher. Codex checks Bash and patch file paths. It cannot see every file read through other tools. Shell parsing is approximate. Scripts, aliases, expansions and indirect invocations may be missed or blocked unnecessarily. Keep sandbox and permission controls enabled.
