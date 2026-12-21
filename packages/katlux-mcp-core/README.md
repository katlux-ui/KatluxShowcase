# @katlux/mcp-core

[![npm version](https://img.shields.io/badge/version-0.1.0--alpha.30-orange.svg)](https://www.npmjs.com/package/@katlux/mcp-core)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

Katlux-agnostic Model Context Protocol (MCP) server host, plugin auto-discovery engine, and in-memory workspace introspection server for TypeScript, JavaScript, Vue, Nuxt, SQL, and Node projects.

> **Alpha Software:** This package is currently in public alpha (`@alpha` dist-tag). APIs and tool schemas may evolve between releases. Always install using `@alpha`.

## Features

- **Single Unified MCP Server Host**: Configure `@katlux/mcp-core` once in your IDE (`Cursor`, `VS Code`, `Antigravity`, `Claude Desktop`).
- **Allowlisted & Explicit Plugin Loading**: Loads allowlisted plugins (`@katlux/mcp-helper`, `@katlux/mcp-workflow`) exclusively from the server's own installation, or additional plugins passed explicitly via `--plugin <path|package>` (never auto-scans workspace repositories or working-directory `node_modules`).
- **Dynamic Workspace Introspection (`katlux_inspect_project`)**: `overview`, `stats`, `components`, `types`, `sql`, `slice` (cross-stack dependency tracing), `diff` (semantic git diff & change-impact indexing), and `tests` (unit + BDD suite mapping).
- **Intent-Tiered Token Budgets & Local Mode**: Automatically scales output caps across summary (`~900` tokens), structural (`~1500` tokens), and `includeCode: true` (`~2400` tokens) queries; configurable via `KATLUX_MCP_BUDGET=compact|balanced|max` or `KATLUX_MCP_MODE=local` (flat GBNF-safe primitive schemas, omitted `katlux_batch` in `ListTools`, ultra-short instructions, and automatic `compact` budget for 7B–32B local models).
- **Security Hardened**: Workspace confinement, UNC path rejection, secret denylist, source redaction, lazy workspace indexing (deferred until the first inspection tool call by default; opt into startup background prewarm via `--prewarm` or `KATLUX_MCP_PREWARM=1`), and default-off completion script execution (opt in via `--allow-exec` or `KATLUX_MCP_ALLOW_EXEC=1`).

## Usage

```bash
npx -y @katlux/mcp-core@alpha
# Or with an explicit plugin:
npx -y @katlux/mcp-core@alpha --plugin @katlux/mcp-helper
# Compact budget profile for models with smaller context windows:
KATLUX_MCP_BUDGET=compact npx -y @katlux/mcp-core@alpha
# Flat schemas + compact budget + ultra-short instructions for 7B-32B local models (Ollama/llama.cpp):
KATLUX_MCP_MODE=local npx -y @katlux/mcp-core@alpha
```

> **Note:** Desktop MCP clients (such as Claude Desktop) that spawn commands from `$HOME` or `/` must configure `"cwd": "/path/to/your-project"` so workspace confinement resolves the project root safely.

## Documentation & Changelog

- **Monorepo Repository**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase)
- **Changelog & Migration Guide**: [CHANGELOG.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/CHANGELOG.md)

## License & Trademark Policy

The code in this repository is completely free and open-source under the **Apache 2.0 License** (see [LICENSE](./LICENSE)).
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.

To protect our users from fraud, you may not use the "Katlux" name or logo to brand your own modified forks, derivative works, or malicious distributions without explicit permission. You are, however, completely free to state "Built with Katlux" in your projects!

