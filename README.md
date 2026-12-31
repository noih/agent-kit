# agent-kit

Reusable skills and Git safety hooks for coding agents.

## Quick start

Install either component or both. Each command lets you choose your agents.

### Skills

Choose the skills you want for one project or all your projects.

```sh
npx skills@latest add noih/agent-kit
```

[Choose agents, list, update or remove skills](docs/skills.md)

### Git safety hooks

Check Git commands in Claude Code and Codex. Requires Node.js 22.18+ on macOS or Linux.

```sh
npx github:noih/agent-kit hooks install
```

In Codex, open `/hooks` to review and trust the hook.

[Choose agents, list, update or remove hooks](docs/hooks.md)

## Skill catalog

| Area | Skills |
| --- | --- |
| Planning and coordination | [project-context](project-context/SKILL.md), [bdd](bdd/SKILL.md), [sdd](sdd/SKILL.md), [delegate](delegate/SKILL.md), [road](road/SKILL.md), [issue-tracking](issue-tracking/SKILL.md) |
| Design and implementation | [software-design](software-design/SKILL.md), [api-design](api-design/SKILL.md), [backend-principles](backend-principles/SKILL.md), [sql-conventions](sql-conventions/SKILL.md), [nodejs](nodejs/SKILL.md), [react](react/SKILL.md), [rust](rust/SKILL.md), [typescript](typescript/SKILL.md) |
| UI and accessibility | [responsive-strategy](responsive-strategy/SKILL.md), [ui-parity](ui-parity/SKILL.md) |
| Quality and review | [testing](testing/SKILL.md), [code-review](code-review/SKILL.md), [code-quality](code-quality/SKILL.md), [security](security/SKILL.md), [comments](comments/SKILL.md), [punch-list](punch-list/SKILL.md) |
| Delivery and documentation | [commit-conventions](commit-conventions/SKILL.md), [corp-release](corp-release/SKILL.md), [delivery-docs](delivery-docs/SKILL.md), [daily-work-report](daily-work-report/SKILL.md), [video-notes](video-notes/SKILL.md) |

## License

MIT
