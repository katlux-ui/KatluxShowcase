# @katlux/mcp-workflow

[![npm version](https://img.shields.io/badge/version-0.1.0--alpha.28-orange.svg)](https://www.npmjs.com/package/@katlux/mcp-workflow)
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
| `katlux_workflow_task` | Schema-enforced `create`, `update`, `transition` (with close gate and opt-in `runCheck`/`runTest` via `--allow-exec` or `KATLUX_MCP_ALLOW_EXEC=1`), and `archive` |
| `katlux_workflow_inspect` | Structured `list`, `get`, `archive` history indexing, and `doctor` (with `repair: true`) |

## Documentation & Changelog

- **Monorepo Repository**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase)
- **Changelog & Migration Guide**: [CHANGELOG.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/CHANGELOG.md)

## License & Trademark Policy

The code in this repository is completely free and open-source under the **Apache 2.0 License** (see [LICENSE](./LICENSE)).
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.

To protect our users from fraud, you may not use the "Katlux" name or logo to brand your own modified forks, derivative works, or malicious distributions without explicit permission. You are, however, completely free to state "Built with Katlux" in your projects!

