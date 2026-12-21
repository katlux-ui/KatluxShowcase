# @katlux/mcp-helper

[![npm version](https://img.shields.io/badge/version-0.1.0--alpha.30-orange.svg)](https://www.npmjs.com/package/@katlux/mcp-helper)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

Katlux UI Toolkit & Data Providers plugin for [`@katlux/mcp-core`](../katlux-mcp-core). Installing `@katlux/mcp-helper` automatically installs `@katlux/mcp-core` and plugs Katlux component/provider/token lookups, scaffolding, code validation, and workspace AST enrichers into Core's single MCP server process.

> **Alpha Software:** This package is currently in public alpha (`@alpha` dist-tag). APIs and tool schemas may evolve between releases. Always install using `@alpha`.

## Installation

```bash
npm install -D @katlux/mcp-helper@alpha
```

Then configure `@katlux/mcp-core` once in your IDE — Core automatically discovers and mounts `@katlux/mcp-helper`.

## Documentation & Changelog

- **Monorepo Repository**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase)
- **Changelog & Migration Guide**: [CHANGELOG.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/CHANGELOG.md)

## License & Trademark Policy

The code in this repository is completely free and open-source under the **Apache 2.0 License** (see [LICENSE](./LICENSE)).
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.

To protect our users from fraud, you may not use the "Katlux" name or logo to brand your own modified forks, derivative works, or malicious distributions without explicit permission. You are, however, completely free to state "Built with Katlux" in your projects!

