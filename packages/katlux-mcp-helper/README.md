# @katlux/mcp-helper

[![npm version](https://img.shields.io/badge/version-0.1.0--alpha.28-orange.svg)](https://www.npmjs.com/package/@katlux/mcp-helper)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

Katlux UI Toolkit & Data Providers plugin for [`@katlux/mcp-core`](../katlux-mcp-core). Installing `@katlux/mcp-helper` automatically installs `@katlux/mcp-core` and plugs Katlux component/provider/token lookups, scaffolding, code validation, and workspace AST enrichers into Core's single MCP server process.

## Installation

```bash
npm install -D @katlux/mcp-helper@alpha
```

Then configure `@katlux/mcp-core` once in your IDE — Core automatically discovers and mounts `@katlux/mcp-helper`.

