# @katlux/mcp-core

[![npm version](https://img.shields.io/badge/version-0.1.0--alpha.25-orange.svg)](https://www.npmjs.com/package/@katlux/mcp-core)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

Katlux-agnostic Model Context Protocol (MCP) server host, plugin auto-discovery engine, and in-memory workspace introspection server for TypeScript, JavaScript, Vue, Nuxt, SQL, and Node projects.

## Features

- **Single Unified MCP Server Host**: Configure `@katlux/mcp-core` once in your IDE (`Cursor`, `VS Code`, `Antigravity`, `Claude Desktop`).
- **Automatic Plugin Discovery**: Automatically loads installed plugins (`@katlux/mcp-helper`, `@katlux/mcp-workflow`) into the same process with shared RAM index and cross-plugin `katlux_batch`.
- **Dynamic Workspace Introspection (`katlux_inspect_project`)**: `overview`, `stats`, `components`, `types`, `sql`, `slice` (cross-stack dependency tracing), and `diff` (semantic git diff & change-impact indexing).
- **Security Hardened**: Workspace confinement, UNC path rejection, secret denylist, and source redaction.

## Usage

```bash
npx -y @katlux/mcp-core@alpha
```

