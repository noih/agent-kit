# Skills

Browse the [skill catalog](../README.md#skill-catalog) or list available skills without installing them.

```sh
npx skills@latest add noih/agent-kit --list
```

## Install

Choose skills, agents and installation scope interactively.

```sh
npx skills@latest add noih/agent-kit
```

Or run **one** of these commands to select agents up front.

| Install for | Command |
| --- | --- |
| Codex | `npx skills@latest add noih/agent-kit --agent codex` |
| Claude Code | `npx skills@latest add noih/agent-kit --agent claude-code` |
| Both | `npx skills@latest add noih/agent-kit --agent codex claude-code` |

For a global installation, choose skills and agents with this command.

```sh
npx skills@latest add noih/agent-kit --global
```

Use `--project` instead for the current project. To install just the testing skill for both agents globally, run the following command.

```sh
npx skills@latest add noih/agent-kit --skill testing --agent codex claude-code --global
```

## Check the installation

Choose the row that matches where you installed the skills. Run project commands from the project directory.

| Scope | List installed skills | Check for updates |
| --- | --- | --- |
| Project | `npx skills@latest list` | `npx skills@latest check --project --source noih/agent-kit` |
| Global | `npx skills@latest list --global` | `npx skills@latest check --global --source noih/agent-kit` |

## Update

Use `--source` to update only skills installed from this repository.

| Scope | Command |
| --- | --- |
| Project | `npx skills@latest update --project --source noih/agent-kit` |
| Global | `npx skills@latest update --global --source noih/agent-kit` |

## Uninstall

Remove all skills tracked under this repository in the selected scope. If you installed in both scopes, run both commands from the project directory.

| Scope | Command |
| --- | --- |
| Project | `npx skills@latest remove noih/agent-kit` |
| Global | `npx skills@latest remove noih/agent-kit --global` |

To select individual skills instead, omit `noih/agent-kit`. Avoid `remove --all` if you want to keep skills from other sources.
