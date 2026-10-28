# Katlux UI Showcase & Monorepo

Katlux is a modern, high-performance UI toolkit and framework for Nuxt 3 applications.

🌐 **Website**: [katlux.dev](https://katlux.dev) &nbsp;|&nbsp; 💬 **Community**: [GitHub Discussions](https://github.com/katlux-ui/KatluxShowcase/discussions) *(We will open source it soon)*

> ⚠️ **Katlux is currently in alpha.** APIs and features may change between releases. We welcome feedback and contributions from the community!

## Packages

| Package | Version | Description | Install Command |
| --- | --- | --- | --- |
| `@katlux/toolkit` | `0.1.1-alpha.120` | Core UI toolkit, components, and module | `npm install @katlux/toolkit@alpha` |
| `@katlux/providers` | `0.1.1-alpha.106` | Data providers, client-side caching & state | `npm install @katlux/providers@alpha` |
| `@katlux/preset-modern` | `0.1.1-alpha.97` | Modern design preset & styling variables | `npm install @katlux/preset-modern@alpha` |
| `@katlux/preset-dark` | `0.1.1-alpha.28` | Dark mode preset | `npm install @katlux/preset-dark@alpha` |
| `@katlux/block-charts` | `0.1.1-alpha.97` | Pre-built charting block components | `npm install @katlux/block-charts@alpha` |
| `@katlux/block-ecommerce` | `0.1.1-alpha.97` | Pre-built eCommerce block components | `npm install @katlux/block-ecommerce@alpha` |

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

## AI Skills & Reference Guide

Katlux ships modular AI skill files and an index (`KATLUX_INDEX.md`) that document every component API, data provider, design token, and preset configuration. These files are designed to be added to your project so that AI coding assistants (such as Cursor, GitHub Copilot, or Antigravity) can understand the full Katlux API without hallucinating.

**Add the AI skills to your project with a single command:**

```bash
npx @katlux/toolkit katlux-ai-init --all
```

This installs 5 focused skill files and the skill routing index at:
```
.agents/skills/KATLUX_INDEX.md
.agents/skills/katlux-*/SKILL.md
```

Re-run the command at any time to pull the latest version of the skills from the showcase.

## Developer Guide & Repository

For in-depth monorepo setup, contributing, and local development guides, visit the official Developer's Guide:
- **GitHub Repository & Developer Guide**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase) *(We will open source it soon)*
- **Interactive Showcase**: Run `npm run dev` in this monorepo to view component documentation and live examples.

### Local Development & Fresh Clone Setup
When cloning this repository fresh, initialize package stubs and Nuxt type definitions before running the full test suite:
```bash
npm install
npm run dev:packages   # Prepares stubbed package builds and .nuxt types
npm test               # Runs complete unit and page test suites
```

## License & Trademark Policy

The code in this repository is completely free and open-source under the **Apache 2.0 License**. 
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.

