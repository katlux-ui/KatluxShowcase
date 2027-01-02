# @katlux/toolkit

[![npm version](https://img.shields.io/badge/version-0.1.1--alpha.156-orange.svg)](https://www.npmjs.com/package/@katlux/toolkit)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)

Core UI toolkit, WAI-ARIA accessible components, preset system, and Nuxt 3 module for the Katlux framework.

> **Alpha Software:** This package is currently in public alpha (`@alpha` dist-tag). APIs and features may evolve between releases. Always install using `@alpha`.

## Installation

### Option 1: Nuxt CLI (Recommended)
Use the Nuxt CLI to install `@katlux/toolkit` (or a preset such as `@katlux/preset-modern`) and register it in `nuxt.config.ts`:
```bash
npx nuxi module add @katlux/toolkit@alpha
```

### Option 2: Manual Installation
```bash
npm install @katlux/toolkit@alpha
```

Add the module to your `nuxt.config.ts`:
```ts
export default defineNuxtConfig({
  modules: [
    '@katlux/toolkit'
  ]
})
```

Katlux automatically:
- Globally auto-imports all `K*` UI components, `C*` data providers, and `E*` enums.
- Installs `@nuxtjs/i18n` with default English fallbacks if you haven't already configured `@nuxtjs/i18n`.
- Registers Nitro SSR session isolation middleware and CSS design token variables.
- Keeps `katluxToolkit.autoAiReference` disabled (`false`) by default for zero unexpected file writes during `nuxt dev`.

## CLI Utilities

```bash
# Install AI skill references (.agents/skills/) into your project
npx @katlux/toolkit@alpha katlux-ai-init --all

# Scaffold a custom visual preset
npx @katlux/toolkit@alpha create-preset my-preset

# Inspect AI coding session token usage (with reasoning/cumulative context breakdown) & A/B benchmarks
npx @katlux/toolkit@alpha katlux-tokens -p 1
npx @katlux/toolkit@alpha katlux-tokens --report
npx @katlux/toolkit@alpha katlux-tokens --compare <baseline> <katlux> --md
```

See the [With vs Without Katlux Benchmark Suite](https://github.com/katlux-ui/KatluxShowcase/blob/dev/docs/benchmarks/with-vs-without-katlux.md) for the standardized A/B prompt suite and `--compare` protocol across Antigravity, Claude Code, Cursor, and Codex.

## Documentation & Changelog

- **Monorepo Repository**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase)
- **Changelog & Migration Guide**: [CHANGELOG.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/CHANGELOG.md)

## Attributions

This project includes SVG icons from [Lucide](https://lucide.dev/), licensed under the ISC License.

## License & Trademark Policy

The code in this repository is completely free and open-source under the **Apache 2.0 License** (see [LICENSE](./LICENSE)).
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.

To protect our users from fraud, you may not use the "Katlux" name or logo to brand your own modified forks, derivative works, or malicious distributions without explicit permission. You are, however, completely free to state "Built with Katlux" in your projects!
