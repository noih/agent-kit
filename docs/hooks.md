# Git safety hooks

Requires Node.js 22.18+ on macOS or Linux. Keep Node available to your agent's shell. Skills and hooks install independently.

Use the repository owner and name from the Skills install command. Pin a reviewed commit for reproducible installs.

```sh
npx 'github:<owner>/<repo>#<commit>' hooks install --agent all --dry-run
npx 'github:<owner>/<repo>#<commit>' hooks install --agent all
npx 'github:<owner>/<repo>#<commit>' hooks list
npx 'github:<owner>/<repo>#<commit>' hooks doctor
npx 'github:<owner>/<repo>#<commit>' hooks update --dry-run
npx 'github:<owner>/<repo>#<commit>' hooks update
npx 'github:<owner>/<repo>#<commit>' hooks rollback
npx 'github:<owner>/<repo>#<commit>' hooks uninstall --agent all
```

Choose `claude`, `codex` or `all`. Omit `--agent` for interactive selection on install or uninstall. From a checkout, replace the npx invocation with `node dist/cli/main.js`.

The installer copies one runtime into the user's shared hooks directory. It adds a Bash `PreToolUse` entry to each selected agent's user settings, preserving other hooks and keeping a backup beside each changed settings file. Backups may contain sensitive settings. Use the same `CLAUDE_CONFIG_DIR` and `CODEX_HOME` for later operations. Use regular config directories and files. Unrelated symlinks outside the managed files are ignored.

## Updates and recovery

Run `update` from the revision you want. It compares the packaged runtime with the installed snapshot using SHA-256. It never fetches a newer revision itself. Both agents switch together, without rewriting their registrations. Repeating `install` adds or repairs registrations and keeps the active snapshot.

The shared `.hook-lock.json` records file hashes, installation time and the source commit when available. After staging the new files, the installer replaces the lock in one rename. `rollback` swaps the current and previous snapshots. The first install has no rollback target. Hashes detect changes against the local record and do not authenticate a package.

If interrupted, repeat the same command for install, update or uninstall. Check `list` before retrying rollback. A hard stop may leave unused staging or backup files. Preserve manual edits before restoring any modified runtime files. For the earlier preview with `.installation.json`, uninstall using that checkout first.

Review the registration in each agent and trust the new hook in Codex via `/hooks`. Restart existing sessions. The doctor checks files and registrations only. Run the isolated tests below to exercise the registered commands.

See [Git safety](../hooks/git-safety/HOOK.md) for the checks and limitations. A missing runtime or a disabled hook can leave commands unchecked. Keep sandbox and permission controls enabled.

## Development

Add a directory under `hooks/` with a matching name, a `HOOK.md` following the Git safety example and an `index.ts` default function accepting `{ command }`. Return a reason to block or `undefined` to pass. The supported frontmatter is limited to the example's single-line fields. Omitted `on_error` defaults to `deny`. Use `allow` to continue after a check throws.

Run `npm run build` and `npm test`. Commit the generated JavaScript so installs need no build step.
