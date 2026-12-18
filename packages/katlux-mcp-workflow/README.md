# @katlux/mcp-workflow

![npm version](https://img.shields.io/badge/npm-0.1.0--alpha.0-blue)

Katlux-agnostic, schema-enforced AI task & workflow plugin for [`@katlux/mcp-core`](../katlux-mcp-core/README.md).

## Overview

`@katlux/mcp-workflow` gives coding agents structured, validation-gated CRUD over `todo/tasks/`, `todo/archive/`, and `todo/INDEX.md` inside **any** workspace (TypeScript, Nuxt, Node, Python, Go, or plain repositories). It contains zero Katlux UI component or DataProvider dependencies.

When installed alongside `@katlux/mcp-core`, it auto-registers three workflow tools into the single Core MCP server:

| Tool | Role |
| :--- | :--- |
| `katlux_workflow_init` | Bootstraps `todo/tasks/`, `todo/archive/`, and `todo/INDEX.md` idempotently |
| `katlux_workflow_task` | Schema-enforced `create`, `update`, `transition` (with close gate and opt-in `runCheck`/`runTest` via `--allow-exec` or `KATLUX_MCP_ALLOW_EXEC=1`), and `archive` |
| `katlux_workflow_inspect` | Structured `list`, `get`, `archive` history indexing, and `doctor` (with `repair: true`) |

