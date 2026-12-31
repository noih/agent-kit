# Git safety hooks

[Git safety](../hooks/git-safety/HOOK.md) checks shell commands for force pushes, branch deletion, hard resets and destructive cleans. It works independently of Skills.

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

Both agents share one runtime. Preview the update, then apply it.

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

Add a directory under `hooks/` with a matching name, a `HOOK.md` following the Git safety example and an `index.ts` default function accepting `{ command }`. Return a reason to block or `undefined` to pass. The supported frontmatter is limited to the example's single-line fields. Omitted `on_error` defaults to `deny`. Use `allow` to continue after a check throws.

Run `npm run build` and `npm test`. Commit the generated JavaScript so installs need no build step.
