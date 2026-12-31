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

Add `--project` for the current project or `--global` for all projects. For example, install just the testing skill for both agents globally.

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

Select the skills to remove from the chosen scope.

| Scope | Command |
| --- | --- |
| Project | `npx skills@latest remove` |
| Global | `npx skills@latest remove --global` |
