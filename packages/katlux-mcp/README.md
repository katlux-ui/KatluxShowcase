# @katlux/mcp

[![npm version](https://img.shields.io/badge/version-0.1.0--alpha.25-orange.svg)](https://www.npmjs.com/package/@katlux/mcp)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)

Model Context Protocol (MCP) server providing zero-hallucination API lookups, workspace cross-stack introspection, code validation, and component/provider scaffolding for the Katlux UI ecosystem.

## Installation & Usage

Run directly via `npx` or install as a dev dependency:
```bash
npm install -D @katlux/mcp@alpha
# or run stdio MCP server directly
npx @katlux/mcp
```

Or configure via the Katlux toolkit CLI:
```bash
npx @katlux/toolkit katlux-ai-init --all
```

## Available MCP Tools

- `katlux_query`: Consolidated lookup across components (`component:<Name>`), props (`prop:<Comp>.<Prop>`), providers (`provider:<Name>`), types (`type:<Name>`), design tokens (`token:<Category>`), icons (`icon:<Name>`), and encryption docs (`crypto:<Topic>`).
- `katlux_inspect_project`: AST/SFC workspace introspection (`overview`, `stats`, `components`, `providers`, `presets`, `types`, `sql`, `slice`) with secret denylist confinement and line-range `[Lstart-Lend]` indexing.
- `katlux_validate_code`: Line-numbered diagnostics for Vue/Katlux code snippets and files.
- `katlux_scaffold` / `katlux_scaffold_component` / `katlux_scaffold_provider` / `katlux_create_preset`: Boilerplate scaffolding aligned with Katlux conventions.
- `katlux_batch`: Batched multi-tool execution for token efficiency.

## Documentation & Changelog

- **Monorepo Repository**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase)
- **Changelog & Migration Guide**: [CHANGELOG.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/CHANGELOG.md)

## License & Trademark Policy

The code in this repository is completely free and open-source under the **Apache 2.0 License** (see [LICENSE](./LICENSE)).
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.

To protect our users from fraud, you may not use the "Katlux" name or logo to brand your own modified forks, derivative works, or malicious distributions without explicit permission. You are, however, completely free to state "Built with Katlux" in your projects!

