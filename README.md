# Katlux UI Showcase & Monorepo

[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)
[![Release Channel](https://img.shields.io/badge/channel-alpha-orange.svg)](./CHANGELOG.md)

Katlux is a modern, high-performance UI toolkit, data provider engine, and theming framework for Nuxt 3 / Vue 3 applications.

🌐 **Website**: [katlux.dev](https://katlux.dev) &nbsp;|&nbsp; 💬 **Community**: [GitHub Discussions](https://github.com/katlux-ui/KatluxShowcase/discussions) &nbsp;|&nbsp; 📋 **Changelog**: [CHANGELOG.md](./CHANGELOG.md)

> ⚠️ **Katlux is currently in alpha.** APIs and features may evolve between releases. Review [CHANGELOG.md](./CHANGELOG.md) for breaking changes and migration guides, and check [CONTRIBUTING.md](./CONTRIBUTING.md) to get involved!

## Packages

| Package | Version | Description | Install Command |
| --- | --- | --- | --- |
| `@katlux/toolkit` | `0.1.1-alpha.146` | Core UI toolkit, components, presets, and Nuxt module | `npm install @katlux/toolkit@alpha` |
| `@katlux/providers` | `0.1.1-alpha.133` | Data providers, client/server caching, AEAD & searchable encryption | `npm install @katlux/providers@alpha` |
| `@katlux/preset-modern` | `0.1.1-alpha.120` | Modern design preset & styling variables | `npm install @katlux/preset-modern@alpha` |
| `@katlux/preset-dark` | `0.1.1-alpha.51` | Dark mode preset & styling variables | `npm install @katlux/preset-dark@alpha` |
| `@katlux/block-charts` | `0.1.1-alpha.120` | Pre-built charting block components | `npm install @katlux/block-charts@alpha` |
| `@katlux/block-ecommerce` | `0.1.1-alpha.120` | Pre-built eCommerce block components | `npm install @katlux/block-ecommerce@alpha` |
| `@katlux/mcp` | `0.1.0-alpha.25` | Model Context Protocol (MCP) server & workspace introspection | `npm install @katlux/mcp@alpha` |

## Quick Start

1. Install the core toolkit and any presets you need:
   ```bash
   npm install @katlux/toolkit@alpha
   npm install @katlux/preset-modern@alpha   # optional
   npm install @katlux/preset-dark@alpha     # optional
   ```

2. Register the module in `nuxt.config.ts`:
   ```ts
   export default defineNuxtConfig({
     modules: ['@katlux/toolkit']
   })
   ```

3. Configure your active preset in `app.config.ts`:
   ```ts
   export default defineAppConfig({
     katluxToolkit: {
       presetList: [
         { name: 'Default', value: 'default' },
         { name: 'Modern', value: 'modern' },
         { name: 'Dark', value: 'dark' },
         { name: 'Dark over Modern', value: ['dark', 'modern'] },
       ],
       // Single preset or priority stack — leftmost has highest priority
       activePreset: ['dark', 'modern'],
     },
   })
   ```

## AI Skills & MCP Server

Katlux ships modular AI skill files and an index (`KATLUX_INDEX.md`) that document every component API, data provider, design token, and preset configuration, alongside an MCP server (`@katlux/mcp`) for AI coding assistants.

**Add the AI skills to your project with a single command:**

```bash
npx @katlux/toolkit katlux-ai-init --all
```

This installs focused skill files and the skill routing index at:
```
.agents/skills/KATLUX_INDEX.md
.agents/skills/katlux-*/SKILL.md
```

Re-run the command at any time to pull the latest version of the skills.

## Developer Guide & Repository

- **GitHub Repository**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase)
- **Contributing Guide**: [CONTRIBUTING.md](./CONTRIBUTING.md)
- **Changelog & Migration Guide**: [CHANGELOG.md](./CHANGELOG.md)
- **Interactive Showcase**: Run `npm run dev` in this monorepo to view component documentation and live examples.

### Local Development & Fresh Clone Setup
When cloning this repository fresh, initialize package stubs and Nuxt type definitions before running the full test suite:
```bash
npm install
npm run dev:packages   # Prepares stubbed package builds and .nuxt types
npm run ai:check       # Runs monorepo typechecks across all targets
npm test               # Runs complete unit and page test suites
```

## License & Trademark Policy

The code in this repository is completely free and open-source under the **Apache 2.0 License**.
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.
