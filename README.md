# agent-kit

Reusable skills and safety hooks for coding agents.

## Quick start

Skills and hooks work independently. These commands apply across projects.

### Skills

| Task | Command |
| --- | --- |
| Install and choose skills | `npx skills@latest add noih/agent-kit --global` |
| Update installed skills | `npx skills@latest update --global --source noih/agent-kit` |
| Remove all skills from this repository | `npx skills@latest remove noih/agent-kit --global` |

[Project installs and agent selection](docs/skills.md)

### Safety hooks

Requires Node.js 22.18+ on macOS or Linux.

| Task | Command |
| --- | --- |
| Install for Claude Code and Codex | `npx github:noih/agent-kit hooks install --agent all` |
| Update both agents | `npx github:noih/agent-kit hooks update` |
| Remove from both agents | `npx github:noih/agent-kit hooks uninstall --agent all` |

Claude Code can ask for confirmation. Codex blocks those requests. Review and trust new or changed registrations in Codex via `/hooks`. Uninstall keeps settings backups and unrelated hooks.

[Single-agent installs, previews and rollback](docs/hooks.md)

## Skill catalog

| Area | Skills |
| --- | --- |
| Planning and coordination | [project-context](project-context/SKILL.md), [bdd](bdd/SKILL.md), [sdd](sdd/SKILL.md), [delegate](delegate/SKILL.md), [road](road/SKILL.md), [issue-tracking](issue-tracking/SKILL.md) |
| Design and implementation | [software-design](software-design/SKILL.md), [api-design](api-design/SKILL.md), [backend-principles](backend-principles/SKILL.md), [sql-conventions](sql-conventions/SKILL.md), [nodejs](nodejs/SKILL.md), [react](react/SKILL.md), [rust](rust/SKILL.md), [typescript](typescript/SKILL.md) |
| UI and accessibility | [responsive-strategy](responsive-strategy/SKILL.md), [ui-parity](ui-parity/SKILL.md) |
| Quality and review | [testing](testing/SKILL.md), [code-review](code-review/SKILL.md), [code-quality](code-quality/SKILL.md), [security](security/SKILL.md), [comments](comments/SKILL.md), [punch-list](punch-list/SKILL.md) |
| Delivery and documentation | [commit-conventions](commit-conventions/SKILL.md), [corp-release](corp-release/SKILL.md), [delivery-docs](delivery-docs/SKILL.md), [daily-work-report](daily-work-report/SKILL.md), [video-notes](video-notes/SKILL.md) |

## Hook catalog

| Hook | Event | Checks |
| --- | --- | --- |
| [pretool-guard](hooks/pretool-guard/HOOK.md) | `PreToolUse` | Sensitive file access, file removal, Git operations, package publishing and deployments |

## License

MIT
