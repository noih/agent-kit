# agent-kit

Reusable skills and hooks for coding agents.

## Quick start

Skills and hooks work independently. These commands apply across projects.

### Skills

| Task | Command |
| --- | --- |
| Install and choose skills | `npx skills@latest add noih/agent-kit --global` |
| Update installed skills | `npx skills@latest update --global --source noih/agent-kit` |
| Remove all skills from this repository | `npx skills@latest remove noih/agent-kit --global` |

[Project installs and agent selection](docs/skills.md)

### Hooks

Requires Node.js 22.18+ on macOS or Linux.

| Task | Command |
| --- | --- |
| Install for Claude Code and Codex | `npx github:noih/agent-kit hooks install --agent all` |
| Update both agents | `npx github:noih/agent-kit hooks update` |
| Remove from both agents | `npx github:noih/agent-kit hooks uninstall --agent all` |

Review and trust new or changed registrations in Codex via `/hooks`. Uninstall keeps settings backups and unrelated hooks.

[Single-agent installs, previews and rollback](docs/hooks.md)

## Skill catalog

| Area | Skills |
| --- | --- |
| Planning and coordination | [project-context](skills/project-context/SKILL.md), [bdd](skills/bdd/SKILL.md), [sdd](skills/sdd/SKILL.md), [delegate](skills/delegate/SKILL.md), [road](skills/road/SKILL.md), [issue-tracking](skills/issue-tracking/SKILL.md) |
| Design and implementation | [software-design](skills/software-design/SKILL.md), [api-design](skills/api-design/SKILL.md), [backend-principles](skills/backend-principles/SKILL.md), [sql-conventions](skills/sql-conventions/SKILL.md), [nodejs](skills/nodejs/SKILL.md), [react](skills/react/SKILL.md), [rust](skills/rust/SKILL.md), [typescript](skills/typescript/SKILL.md) |
| UI and accessibility | [responsive-strategy](skills/responsive-strategy/SKILL.md), [ui-parity](skills/ui-parity/SKILL.md) |
| Quality and review | [testing](skills/testing/SKILL.md), [code-review](skills/code-review/SKILL.md), [code-quality](skills/code-quality/SKILL.md), [security](skills/security/SKILL.md), [comments](skills/comments/SKILL.md), [punch-list](skills/punch-list/SKILL.md) |
| Delivery and documentation | [commit-conventions](skills/commit-conventions/SKILL.md), [corp-release](skills/corp-release/SKILL.md), [delivery-docs](skills/delivery-docs/SKILL.md), [daily-work-report](skills/daily-work-report/SKILL.md), [video-notes](skills/video-notes/SKILL.md) |

## Hook catalog

| Hook | Event | Description |
| --- | --- | --- |
| [pretool-guard](hooks/pretool-guard/HOOK.md) | `PreToolUse` | Checks sensitive file access, deletions, Git operations, publishing and deployments. |

## License

MIT
