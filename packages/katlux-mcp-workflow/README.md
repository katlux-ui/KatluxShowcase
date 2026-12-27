# @katlux/mcp-workflow

[![npm version](https://img.shields.io/badge/version-0.1.0--alpha.32-orange.svg)](https://www.npmjs.com/package/@katlux/mcp-workflow)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)

Katlux-agnostic, schema-enforced AI task & workflow plugin for [`@katlux/mcp-core`](../katlux-mcp-core/README.md).

> **Alpha Software:** This package is currently in public alpha (`@alpha` dist-tag). APIs and tool schemas may evolve between releases. Always install using `@alpha`.

## Overview

`@katlux/mcp-workflow` gives coding agents structured, validation-gated CRUD over `todo/tasks/`, `todo/archive/`, and `todo/INDEX.md` inside **any** workspace (TypeScript, Nuxt, Node, Python, Go, or plain repositories). It contains zero Katlux UI component or DataProvider dependencies.

## Installation

```bash
npm install -D @katlux/mcp-workflow@alpha
```

Then configure `@katlux/mcp-core` once in your IDE — Core automatically discovers and mounts `@katlux/mcp-workflow`.

## Registered Tools

When installed alongside `@katlux/mcp-core`, it auto-registers three workflow tools into the single Core MCP server:

| Tool | Role |
| :--- | :--- |
| `katlux_workflow_init` | Bootstraps `todo/tasks/`, `todo/archive/`, and `todo/INDEX.md` idempotently |
| `katlux_workflow_task` | Schema-enforced `create`, `update`, `transition` (with close gate, verification-note requirement when `--allow-exec` is off, and opt-in `runCheck`/`runTest` auto-detecting standard `package.json` check/test scripts via `--allow-exec` or `KATLUX_MCP_ALLOW_EXEC=1`), and `archive` |
| `katlux_workflow_inspect` | Structured `list`, `get`, `milestones`, `archive` history indexing, and `doctor` (with `repair: true`) |

## Human CLI (`katlux-tasks`)

`@katlux/mcp-workflow` also ships the `katlux-tasks` CLI so developers can browse, filter, sort, and inspect tasks from the terminal using the exact same parser and milestone rollups as the MCP server.

### Integrating Into Your Project

Add a `tasks` script to your project's `package.json`:

```json
{
  "scripts": {
    "tasks": "katlux-tasks"
  }
}
```

In Katlux projects using `@katlux/toolkit`, `npx @katlux/toolkit@alpha katlux-ai-init --scripts` injects `"tasks": "katlux-tasks"` automatically when `@katlux/mcp-workflow` is installed in `dependencies` or `devDependencies` (never overwriting an existing `"tasks"` script).

### Usage

```bash
# Default: open ([ ] TODO) and ongoing ([~] IN PROGRESS), sorted by priority -> milestone -> ID
npm run tasks

# Filter by status, priority, milestone, or component
npm run tasks -- --status all
npm run tasks -- --status todo,paused
npm run tasks -- --priority P1 --milestone v1.0.0
npm run tasks -- --sort milestone

# List milestones with active (TODO / WIP / PAUSED / CLOSED) and archived counts
npm run tasks -- --milestones
npm run tasks -- --milestones --active-only

# View full task details (active or archived)
npm run tasks -- --id <ID>
# Or pass the task ID directly
npx katlux-tasks <ID>

# Output structured JSON for scripts or CI
npm run tasks -- --json

# Mutate task status, criteria, milestone, notes, or archive
npm run tasks -- <ID> --set-status in-progress
npm run tasks -- <ID> --check-criterion 0 --notes "Verified unit tests"
npm run tasks -- <ID> --check-all --set-status closed --archive
npm run tasks -- <ID> --set-milestone v1.0.0

# Opt-in check/test execution during mutation (off by default)
npm run tasks -- <ID> --check-all --set-status closed --run-check --run-test

# Backfill Parent Task fields and ## Subtasks sections (idempotent)
npm run tasks -- --migrate --dry-run
npm run tasks -- --migrate
```

Run `npx katlux-tasks --help` for all flags.

### Parent/Subtask Sync & Criteria-to-Status Rules

- **Parent/subtask linking**: Subtasks carry a `- **Parent Task**: \`<PARENT-ID>\`` metadata field, and parent tasks maintain a synchronized `## 3. Subtasks` checklist (`- [x] **<CHILD-ID>**: <title> (\`<status>\`)`). Creating or updating a subtask automatically updates its parent's `## 3. Subtasks` section.
- **Criteria-to-status state machine**: Checking acceptance criteria on a `[ ] TODO` task advances it cleanly as work progresses; closing a task (`[x] CLOSED`) requires all acceptance criteria to be checked and verification notes (or an explicit opt-in `--run-check`/`--run-test` pass). Reopening or unchecking criteria keeps status consistent with remaining work.
- **Idempotent migration**: Use `katlux-tasks --migrate` (preview with `--dry-run`) to backfill `Parent Task` fields and `## Subtasks` sections on existing task files.

## AI Agent Integration

Keep humans on `katlux-tasks` (`npm run tasks`) and AI coding agents on the MCP tools. Add this snippet to your repository's `AGENTS.md` (or `.clinerules` / `.continuerules`):

```markdown
## Task & Workflow Management
- Never read, write, or edit `todo/**` directly.
- Use `katlux_workflow_inspect(action="list", status/priority/milestone/component, sortBy="priority"|"id"|"milestone")` for compact ID + Title lists.
- Use `katlux_workflow_inspect(action="milestones")` for milestone counts and status rollups.
- Use `katlux_workflow_inspect(action="get", id="<ID>")` for full single-task details.
- Use `katlux_workflow_task` for `create`, `update`, `transition`, and `archive`.
- When suggesting a command to a human developer, use `npm run tasks` (e.g. `npm run tasks -- --milestones` or `npm run tasks -- --id <ID>`).
```

## Documentation & Changelog

- **Monorepo Repository**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase)
- **Changelog & Migration Guide**: [CHANGELOG.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/CHANGELOG.md)

## License & Trademark Policy

The code in this repository is completely free and open-source under the **Apache 2.0 License** (see [LICENSE](./LICENSE)).
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.

To protect our users from fraud, you may not use the "Katlux" name or logo to brand your own modified forks, derivative works, or malicious distributions without explicit permission. You are, however, completely free to state "Built with Katlux" in your projects!

