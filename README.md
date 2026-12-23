# Katlux UI Showcase & Monorepo

[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)
[![Release Channel](https://img.shields.io/badge/channel-alpha-orange.svg)](./CHANGELOG.md)
[![CI](https://github.com/katlux-ui/KatluxShowcase/actions/workflows/ci.yml/badge.svg)](https://github.com/katlux-ui/KatluxShowcase/actions/workflows/ci.yml)

**Katlux** is a modern, high-performance UI toolkit, reactive data provider engine, and stacked theming framework for **Nuxt 3 / Vue 3** applications.

🚀 **[Live Demo (katlux.dev)](https://katlux.dev)** &nbsp;|&nbsp; 💬 **[GitHub Discussions](https://github.com/katlux-ui/KatluxShowcase/discussions)** &nbsp;|&nbsp; 📋 **[Changelog](./CHANGELOG.md)**

> [!NOTE]
> **Katlux is currently in public alpha.** APIs and features may evolve between releases. Review [CHANGELOG.md](./CHANGELOG.md) for breaking changes and migration guides, and check [CONTRIBUTING.md](./CONTRIBUTING.md) to get involved.

## Why Katlux?

- **Stacked Presets & Theming**: Compose and override design presets at runtime (e.g. `['dark', 'modern']` over `default`) with zero-runtime CSS custom properties.
- **Headless Reactive DataProviders**: Built-in pagination, sorting, filtering, batch ingestion, and client/server caching via `@katlux/providers`.
- **Optional Searchable Encryption**: Client-side AEAD (`AES-GCM`) and searchable encryption for sensitive tabular datasets out of the box.
- **AI & MCP-Native Tooling**: Ships modular AI skills (`npx @katlux/toolkit@alpha katlux-ai-init --all`) and MCP servers (`@katlux/mcp-core`, `@katlux/mcp-helper`, `@katlux/mcp-workflow`) for coding assistants.

## Usage Example

```vue
<script setup lang="ts">
import { CFlatClientDataProvider } from '@katlux/providers'

const provider = new CFlatClientDataProvider({ pageSize: 5 })

await provider.setData([
  { id: 1, name: 'Ada Lovelace', role: 'Architect', status: 'Active' },
  { id: 2, name: 'Alan Turing', role: 'Researcher', status: 'Active' },
  { id: 3, name: 'Grace Hopper', role: 'Compiler Lead', status: 'Active' },
])
</script>

<template>
  <KDatatable
    :data-provider="provider"
    :column-headers="{ id: 'ID', name: 'Name', role: 'Role', status: 'Status' }"
  />
</template>
```

## Packages

| Package | Version | Description | Install Command |
| --- | --- | --- | --- |
| `@katlux/toolkit` | `0.1.1-alpha.151` | Core UI toolkit, components, presets, and Nuxt module | `npm install @katlux/toolkit@alpha` |
| `@katlux/providers` | `0.1.1-alpha.138` | Data providers, client/server caching, AEAD & searchable encryption | `npm install @katlux/providers@alpha` |
| `@katlux/preset-modern` | `0.1.1-alpha.125` | Modern design preset & styling variables | `npm install @katlux/preset-modern@alpha` |
| `@katlux/preset-dark` | `0.1.1-alpha.56` | Dark mode preset & styling variables | `npm install @katlux/preset-dark@alpha` |
| `@katlux/block-charts` | `0.1.1-alpha.125` | Pre-built charting block components | `npm install @katlux/block-charts@alpha` |
| `@katlux/block-ecommerce` | `0.1.1-alpha.125` | Pre-built eCommerce block components | `npm install @katlux/block-ecommerce@alpha` |
| `@katlux/mcp-core` | `0.1.0-alpha.30` | Model Context Protocol (MCP) core server & plugin host | `npm install @katlux/mcp-core@alpha` |
| `@katlux/mcp-helper` | `0.1.0-alpha.30` | Katlux UI & DataProvider MCP tools plugin | `npm install @katlux/mcp-helper@alpha` |
| `@katlux/mcp-workflow` | `0.1.0-alpha.30` | Schema-enforced AI task & workflow MCP plugin | `npm install @katlux/mcp-workflow@alpha` |

> [!IMPORTANT]
> Katlux packages are published under the `@alpha` dist-tag on npm. We recommend appending `@alpha` when installing or running CLI commands to stay explicitly on the active alpha channel (npm `latest` currently points to the same alpha releases; legacy `@beta` snapshots are unsupported).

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

Katlux ships modular AI skill files and an index (`KATLUX_INDEX.md`) that document every component API, data provider, design token, and preset configuration, alongside modular MCP servers (`@katlux/mcp-core`, `@katlux/mcp-helper`, `@katlux/mcp-workflow`) for AI coding assistants.

**Add the AI skills to your project with a single command:**

```bash
npx @katlux/toolkit@alpha katlux-ai-init --all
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
- **Code of Conduct**: [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)
- **Security Policy**: [SECURITY.md](./SECURITY.md)
- **Support**: [.github/SUPPORT.md](./.github/SUPPORT.md)
- **Changelog & Migration Guide**: [CHANGELOG.md](./CHANGELOG.md)
- **Interactive Showcase**: Run `npm run dev` in this monorepo to view component documentation and live examples.

### Local Development & Fresh Clone Setup
When cloning this repository fresh, build the workspace packages before running the full test suite:
```bash
npm install
npm run build:packages # Builds workspace packages and .nuxt types
npm run ai:check       # Runs fast monorepo typechecks & lint checks
npm run ai:test        # Runs full unit/page suite (error-only output)
```

### Scripts & Testing Reference

#### AI-Compact & Token Scripts
| Script | Description |
| --- | --- |
| `npm run ai:check` | Fast monorepo pre-flight check (typechecks/lint; not the full test suite) |
| `npm run ai:test` | Full Vitest unit & page suite with verbose passing output suppressed (errors only) |
| `npm run ai:test:changed` | Runs `ai:test` only for files changed in git |
| `npm run ai:test:e2e` | Playwright E2E suite in AI-compact error-only mode |
| `npm run ai:test:bdd` | Playwright BDD suite in AI-compact error-only mode |
| `npm run ai:test:all` | Runs `ai:test`, `ai:test:e2e`, and `ai:test:bdd` sequentially |
| `npm run ai:tokens` | Runs the Katlux design token CLI (`@katlux/toolkit`) |
| `npm run ai:tokens:report` | Generates a full design token usage/coverage report |
| `npm run ai:mcp:stats` | Prints `@katlux/mcp-core` workspace index memory & timing stats |

#### Unit, Page, E2E & BDD Tests
| Script | Description |
| --- | --- |
| `npm test` | Full Vitest suite (`vitest run --reporter=verbose`) |
| `npm run test:unit` | Package unit tests only (`vitest run packages/ --reporter=verbose`) |
| `npm run test:pages` | Showcase page tests only (`vitest run tests/pages --reporter=verbose`) |
| `npm run test:changed` | Vitest for git-changed files |
| `npm run test:related` | Vitest for files related to specified paths |
| `npm run test:watch` | Interactive Vitest watch mode |
| `npm run test:ui` | Vitest browser UI |
| `npm run test:coverage` | Full Vitest suite with V8 code coverage |
| `npm run audit:coverage` | Audits test coverage across packages and pages |
| `npm run test:e2e` | Playwright end-to-end tests |
| `npm run test:e2e:ui` | Playwright E2E interactive UI |
| `npm run bdd:gen` | Generates Playwright BDD test files from `.feature` specs |
| `npm run test:bdd` | Generates and runs Playwright BDD tests |

#### Build, Lint, Typecheck & Verification
| Script | Description |
| --- | --- |
| `npm run dev` | Builds package stubs and starts the Showcase Nuxt dev server |
| `npm run dev:packages` | Runs `unbuild --stub` / `dev` across all workspace packages |
| `npm run build` | Builds all workspace packages and the Showcase app |
| `npm run build:packages` | Builds all workspace packages |
| `npm run build:showcase` | Builds `@katlux/showcase` |
| `npm run lint` | Prepares Nuxt types and runs ESLint (`--quiet`) |
| `npm run typecheck:all` | Runs `vue-tsc` / `tsc` across root, toolkit, providers, MCP packages, and showcase |
| `npm run verify` | Builds packages & showcase, runs `lint`, `typecheck:all`, and `ai:test` |
| `npm run verify:full` | Full build, `lint`, `typecheck:all`, `npm test`, `test:e2e`, and `test:bdd` |

## License & Trademark Policy

The code in this repository is completely free and open-source under the [Apache 2.0 License](./LICENSE).
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.
