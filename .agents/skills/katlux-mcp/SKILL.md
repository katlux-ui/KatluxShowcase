---
name: katlux-mcp
description: Setup, configure, and troubleshoot Katlux MCP servers (@katlux/mcp-core, @katlux/mcp-helper, @katlux/mcp-workflow) across IDEs and token budget profiles. Use when installing Katlux MCP, wiring IDE config files, enabling plugins, tuning KATLUX_MCP_BUDGET, or diagnosing MCP server issues.
---

# Katlux MCP Setup & Configuration

Use **one** MCP host entry (`@katlux/mcp-core`) in your editor. Core builds an in-memory AST, dependency graph, and redacted workspace text index (covering `.md` docs, `bin/*.mjs` CLI scripts, config files, `package.json` dependency & script manifests, external package usage edges, missing/unused dependency diagnostics, circular file import detection, Vue SFC `<template>`/`<script>`/`<style>` `[Lstart-Lend]` section ranges, CSS/SCSS class selectors, `--token:` definitions vs `var(--token)` consumptions, SCSS `$variables`/`@mixins`, undefined token / unused scoped class diagnostics, chronological SQL & JS/TS migration timelines, effective table schemas, indexes/enums/triggers/RLS policies, and ORM-vs-migration schema drift detection, while strictly blocking `node_modules` and secret-denylisted paths), keeps it fresh with lazy filesystem watcher dirty-flag invalidation (falling back to mtime delta sync when watchers are unavailable) and incremental per-file graph patching, coalesces snapshots inside `katlux_batch`, and mounts any co-installed or explicitly passed `@katlux/mcp-*` plugins.

---

## 1. Choose Packages to Install

| Project Type | Packages to Install | What Activates |
| :--- | :--- | :--- |
| **Katlux UI / Nuxt App** | `npm install -D @katlux/mcp-helper@alpha` | Installs `@katlux/mcp-core` automatically + adds `katlux_query` (with constraint headers, linked type signatures, and fuzzy/synonym resolution), `katlux_scaffold`, `katlux_validate_code` (with drop-in replacement fix hints), and `providers` / `presets` inspection scopes |
| **Non-Katlux TS / JS / Vue / SQL Repo** | `npm install -D @katlux/mcp-core@alpha` | Core only (`katlux_inspect_project`, `katlux_batch`) — zero Katlux UI noise |
| **Opt-In Task Management** | `npm install -D @katlux/mcp-workflow@alpha` | Adds `katlux_workflow_init`, `katlux_workflow_task`, `katlux_workflow_inspect` (including `milestones`), and the `katlux-tasks` human CLI |

---

## 2. Automatic Setup (Recommended)

Inside projects using `@katlux/toolkit`, run `katlux-ai-init` instead of hand-editing config files:

```bash
# Sync .agents/skills/, AGENTS.md (with node_modules prohibition), .agents/mcp_config.json, Cursor, VS Code, and local AI rules
npx @katlux/toolkit@alpha katlux-ai-init --all

# Target specific editors/assistants or inject package.json scripts ("ai:check" only if no check/typecheck/lint script exists, plus "tasks" when @katlux/mcp-workflow is installed)
npx @katlux/toolkit@alpha katlux-ai-init --cursor
npx @katlux/toolkit@alpha katlux-ai-init --vscode --scripts
npx @katlux/toolkit@alpha katlux-ai-init --local
npx @katlux/toolkit@alpha katlux-ai-init --continue
npx @katlux/toolkit@alpha katlux-ai-init --cline
npx @katlux/toolkit@alpha katlux-ai-init --dry-run
```

---

## 3. Manual Client Configurations (Exact Version Pinning)

Because `npx` executes inside an isolated temporary cache and Core never scans workspace `cwd/node_modules`, manual `npx` configs must co-install and pin exact matching versions via `-p` and pass `--plugin` flags (replace `<version>` with the exact matching version from your `package.json` / lockfile, or run `katlux-ai-init` to resolve and pin it automatically).

### Cursor / Antigravity / `.mcp.json` (`mcpServers` schema)

```json
{
  "mcpServers": {
    "katlux": {
      "command": "npx",
      "args": [
        "-y",
        "-p", "@katlux/mcp-core@<version>",
        "-p", "@katlux/mcp-helper@<version>",
        "-p", "@katlux/mcp-workflow@<version>",
        "katlux-mcp-core",
        "--plugin", "@katlux/mcp-helper",
        "--plugin", "@katlux/mcp-workflow"
      ]
    }
  }
}
```

### VS Code Copilot (`.vscode/mcp.json` + `.vscode/settings.json`)

VS Code requires `"servers"` at the root and `"type": "stdio"`:

```json
{
  "servers": {
    "katlux": {
      "type": "stdio",
      "command": "npx",
      "args": [
        "-y",
        "-p", "@katlux/mcp-core@<version>",
        "-p", "@katlux/mcp-helper@<version>",
        "-p", "@katlux/mcp-workflow@<version>",
        "katlux-mcp-core",
        "--plugin", "@katlux/mcp-helper",
        "--plugin", "@katlux/mcp-workflow"
      ]
    }
  }
}
```

Enable discovery and `node_modules` exclusions in `.vscode/settings.json`:

```json
{
  "chat.mcp.autostart": "newAndOutdated",
  "chat.mcp.discovery.enabled": true,
  "search.exclude": {
    "**/node_modules": true
  },
  "files.exclude": {
    "**/node_modules": true
  },
  "files.watcherExclude": {
    "**/node_modules/**": true
  }
}
```

### Global / Desktop Hosts Spawned from `$HOME` or `/`

Core rejects `$HOME` and `/` as workspace roots for security. Any global host that does not launch inside the project directory **must** pass `"cwd"`:

```json
{
  "mcpServers": {
    "katlux": {
      "command": "npx",
      "cwd": "/abs/path/to/your-project",
      "args": [
        "-y",
        "-p", "@katlux/mcp-core@<version>",
        "-p", "@katlux/mcp-helper@<version>",
        "-p", "@katlux/mcp-workflow@<version>",
        "katlux-mcp-core",
        "--plugin", "@katlux/mcp-helper",
        "--plugin", "@katlux/mcp-workflow"
      ]
    }
  }
}
```

### Running Directly from a Monorepo Source Tree

For security, Core never auto-executes workspace `packages/` directories — it only auto-discovers allowlisted `@katlux/mcp-*` packages installed alongside Core inside `node_modules`. When running straight from built monorepo sources, pass `--plugin` explicitly:

```json
{
  "mcpServers": {
    "katlux": {
      "command": "node",
      "args": [
        "/abs/path/to/KatluxShowcase/packages/katlux-mcp-core/bin/katlux-mcp-core.mjs",
        "--plugin",
        "/abs/path/to/KatluxShowcase/packages/katlux-mcp-helper",
        "--plugin",
        "/abs/path/to/KatluxShowcase/packages/katlux-mcp-workflow"
      ]
    }
  }
}
```

---

## 4. Tuning Output Budget by Context Window (`KATLUX_MCP_BUDGET`)

Set `KATLUX_MCP_BUDGET` in the server `env` block to match your model's context window:

| Profile | Summary (`overview`, `stats`, `sql`) | Structural (`slice`, `diff`, `tests`, `files`, `components`, `types`) | With Code (`includeCode: true`) | Best For |
| :--- | :--- | :--- | :--- | :--- |
| `compact` | `2,800` chars (~700 tok) | `3,400` chars (~850 tok) | `5,000` chars (~1,250 tok, 60 lines/fn) | Tight context windows |
| `balanced` *(default)* | `3,600` chars (~900 tok) | `6,000` chars (~1,500 tok) | `9,500` chars (~2,400 tok, up to 100 lines/fn) | Standard multi-turn workflows |
| `max` | `4,800` chars (~1,200 tok) | `8,000` chars (~2,000 tok) | `11,000` chars (~2,750 tok, up to 130 lines/fn) | Large-context deep audits |

```json
"env": {
  "KATLUX_MCP_BUDGET": "compact"
}
```

### Local Small-Context Mode (`KATLUX_MCP_MODE=local`)

For local 7B–32B coding models (such as Qwen-Coder running under Ollama or llama.cpp GBNF grammar decoders) with 8k–16k context windows, set `KATLUX_MCP_MODE=local`:

- Automatically activates `KATLUX_MCP_BUDGET=compact` (unless overridden explicitly by `KATLUX_MCP_BUDGET`).
- Flattens all `ListTools` input schemas to flat primitive/string properties with zero `oneOf`/`anyOf`/`allOf` unions or nested object/array schemas and trimmed optional parameters.
- Omits `katlux_batch` from `ListTools` to eliminate nested polymorphic batch arrays and reduce tool-schema token footprint (while keeping `CallTool` dispatch compatible).
- Emits ultra-short imperative server instructions tailored for 7B–32B coding models.

```json
"env": {
  "KATLUX_MCP_MODE": "local"
}
```

### Running Completion Gates (`--allow-exec` / `KATLUX_MCP_ALLOW_EXEC`)

For security, `katlux_workflow_task` refuses `runCheck` and `runTest` execution by default and does not auto-run workspace scripts on task close — instead, closing a task (`[x] CLOSED`) requires non-empty verification `notes` recording the check/test commands and results (or an explicit waiver when none exist). To opt into automated script execution at server startup, pass `--allow-exec` or set `KATLUX_MCP_ALLOW_EXEC=1`. When enabled, `katlux_workflow_task` auto-detects standard scripts from root `package.json` (`ai:check` → `check` → `typecheck`/`lint` for checks; `ai:test` → `test:unit` → `test` for tests, ignoring npm's placeholder `"no test specified"` script) and fails loudly if a requested slot is missing:

```json
"env": {
  "KATLUX_MCP_ALLOW_EXEC": "1"
}
```

### Opt-In Startup Workspace Prewarm (`--prewarm` / `KATLUX_MCP_PREWARM`)

By default, `@katlux/mcp-core` defers workspace indexing until the first inspection tool call so server startup performs no eager filesystem crawling. To opt into background pre-warming right after startup, pass `--prewarm` or set `KATLUX_MCP_PREWARM=1`:

```json
"env": {
  "KATLUX_MCP_PREWARM": "1"
}
```

---

## 5. Workflow CLI & AI Task Integration (`@katlux/mcp-workflow`)

When using `@katlux/mcp-workflow`, keep a clear boundary between human inspection and AI agent tool calls:

- **Humans**: run the bundled `katlux-tasks` CLI (via `npm run tasks`).
- **AI Agents**: call `katlux_workflow_inspect` and `katlux_workflow_task` — never read, edit, or parse `todo/**` directly.

### Project Setup

Install `@katlux/mcp-workflow` and wire the `tasks` script in `package.json` (or run `npx @katlux/toolkit@alpha katlux-ai-init --scripts` after installing `@katlux/mcp-workflow` to inject `"tasks": "katlux-tasks"` automatically):

```json
{
  "scripts": {
    "tasks": "katlux-tasks"
  }
}
```

### Common CLI Commands

```bash
npm run tasks                                          # Default: open ([ ] TODO) + ongoing ([~] IN PROGRESS), sorted by priority -> milestone -> ID
npm run tasks -- --status paused,in-progress           # Filter by status (todo, in-progress, paused, closed, open, active, all)
npm run tasks -- --priority P1 --milestone v0.4.0-alpha
npm run tasks -- --sort milestone                      # Sort by priority (default), milestone, id, or status
npm run tasks -- --milestones                          # Show active + archived counts per milestone
npm run tasks -- --milestones --active-only            # Hide milestones with 0 active tasks
npm run tasks -- --id <ID>                             # Show full task details (active or archived)
npm run tasks -- --json                                # Structured JSON output for scripting/CI

# Console task mutations & migration
npm run tasks -- <ID> --set-status in-progress         # Set status (todo, in-progress, paused, closed)
npm run tasks -- <ID> --check-criterion 0 --notes "OK" # Check/uncheck criteria by index or text match
npm run tasks -- <ID> --check-all --set-status closed --archive
npm run tasks -- <ID> --set-milestone v1.0.0           # Move task to target milestone
npm run tasks -- --migrate --dry-run                   # Preview Parent Task / ## Subtasks backfill
npm run tasks -- --migrate                             # Apply idempotent Parent Task / ## Subtasks backfill
```

Opt-in `--run-check` and `--run-test` flags execute project check/test commands during CLI mutations (off by default).

### Parent/Subtask Sync & Criteria-to-Status Rules

- Subtasks store `- **Parent Task**: \`<PARENT-ID>\`` and parent tasks keep a synchronized `## 3. Subtasks` checklist; creating or updating a subtask syncs its parent automatically.
- Acceptance criteria and status stay synchronized: closing (`[x] CLOSED`) requires all criteria checked plus verification notes (or passing `--run-check`/`--run-test`).

### Recommended `AGENTS.md` Snippet

```markdown
## Task & Workflow Management
- Never read, write, or edit `todo/**` directly.
- Use `katlux_workflow_inspect(action="list", status/priority/milestone/component, sortBy="priority"|"id"|"milestone")` for compact ID + Title lists.
- Use `katlux_workflow_inspect(action="milestones")` for milestone counts and status rollups.
- Use `katlux_workflow_inspect(action="get", id="<ID>")` for full single-task details.
- Use `katlux_workflow_task` for `create`, `update`, `transition`, and `archive`.
- For human terminal browsing, recommend `npm run tasks` (e.g. `npm run tasks -- --milestones` or `npm run tasks -- --id <ID>`).
```

---

## 6. Verification & Troubleshooting

1. **Inspect active plugins, file counts, and RAM footprint from CLI**:
   ```bash
   npx @katlux/mcp-core@alpha --stats
   # Or with explicit monorepo plugins:
   node packages/katlux-mcp-core/bin/katlux-mcp-core.mjs --plugin ./packages/katlux-mcp-helper --plugin ./packages/katlux-mcp-workflow --stats
   ```
2. **Helper tools (`katlux_query`, `katlux_scaffold`, `katlux_validate_code`) missing**:
   - Confirm `@katlux/mcp-helper` is installed alongside `@katlux/mcp-core` (or passed via `--plugin`), and that the workspace `package.json` depends on `@katlux/*`.
   - Reload/restart MCP servers in the IDE after editing config files.
3. **`Security Error: User home directory ... cannot be used as a workspace root`**:
   - Add `"cwd": "/abs/path/to/your-project"` to the server entry.
4. **Measure & benchmark token savings With vs Without Katlux**:
   ```bash
   npx @katlux/toolkit@alpha katlux-tokens --compare <baseline> <katlux> --md
   ```
   See `docs/benchmarks/with-vs-without-katlux.md` for the standardized 5-task A/B benchmark prompt suite across Antigravity, Claude Code, Cursor, and Codex.
