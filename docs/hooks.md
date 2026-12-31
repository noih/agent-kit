# Hooks

Hooks run in response to agent events. Browse the [hook catalog](../README.md#hook-catalog) to see what each hook does.

Requires Node.js 22.18+ on macOS or Linux. Node must be available in the agent's shell.

## Install

Choose agents interactively. Hooks apply across projects for the selected agents.

```sh
npx github:noih/agent-kit hooks install
```

Or run **one** of these commands.

| Install for | Command |
| --- | --- |
| Codex only | `npx github:noih/agent-kit hooks install --agent codex` |
| Claude Code only | `npx github:noih/agent-kit hooks install --agent claude` |
| Both | `npx github:noih/agent-kit hooks install --agent all` |

Append `--dry-run` to preview changes. Existing hooks stay enabled, so overlapping rules can still block commands. The installer backs up changed settings files beside the originals. These backups may contain sensitive settings.

In Codex, open `/hooks` and review and trust the new hook. Restart existing sessions.

## Check the installation

```sh
npx github:noih/agent-kit hooks list
npx github:noih/agent-kit hooks doctor
```

`doctor` checks files and registrations. It cannot confirm that an agent trusts or runs the hook.

## Update

**Upgrading from Git safety to [pretool-guard](../hooks/pretool-guard/HOOK.md)?** All Git pushes and cleans now trigger a denial, including dry runs. Claude Code asks before a hard reset in the primary checkout. Codex blocks requests that require confirmation. Review the new matcher in Codex via `/hooks` and restart existing sessions.

Both agents share one runtime. Updates and rollbacks change the managed registration when its tool matcher changes. Preview the update, then apply it.

```sh
npx github:noih/agent-kit hooks update --dry-run
npx github:noih/agent-kit hooks update
```

### Roll back

Run this once to swap the current and previous snapshots.

```sh
npx github:noih/agent-kit hooks rollback
```

## Uninstall

Remove both registrations and the shared runtime, including the current and previous snapshots. Existing settings backups and unrelated hooks remain.

```sh
npx github:noih/agent-kit hooks uninstall --agent all
```

To disconnect just one agent, choose it interactively. The shared runtime stays installed until the last agent is removed.

```sh
npx github:noih/agent-kit hooks uninstall
```

## Recovery

Use the same `CLAUDE_CONFIG_DIR` and `CODEX_HOME` as during installation. If interrupted, repeat the install, update or uninstall command. Check `list` before retrying a rollback. For the earlier preview with `.installation.json`, uninstall using that checkout first.

## Development

From a checkout, use `node dist/cli/main.js hooks install --dry-run` to preview local changes.

Each hook directory contains a `HOOK.md` and an `index.ts` default function. Use the [guard](../hooks/pretool-guard/HOOK.md) as a template. The supported lifecycle event is `PreToolUse`. The matcher is a tool-name regex. Codex maps `Bash` to shell calls and `Edit` or `Write` to `apply_patch`.

The function receives the native event with `tool_name`, `tool_input` and `cwd`. Return `undefined` to preserve normal permission checks. An explicit decision contains `decision` and `reason`. Deny takes priority over ask, then allow. An exception blocks by default. Setting `on_error: allow` skips the failed check.

Run `npm run build` and `npm test`. Commit the generated JavaScript so installs need no build step.
