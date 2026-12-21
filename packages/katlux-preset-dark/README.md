# @katlux/preset-dark

[![npm version](https://img.shields.io/badge/version-0.1.1--alpha.54-orange.svg)](https://www.npmjs.com/package/@katlux/preset-dark)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)

Dark mode design preset and CSS variable overrides for `@katlux/toolkit` components.

> **Alpha Software:** This package is currently in public alpha (`@alpha` dist-tag). APIs and styling tokens may evolve between releases. Always install using `@alpha`.

## Installation

### Option 1: Using Nuxt CLI (Recommended)
```bash
npx nuxi module add @katlux/preset-dark@alpha
```

### Option 2: Manual Installation
```bash
npm install @katlux/preset-dark@alpha
```

Register the module in `nuxt.config.ts`:
```ts
export default defineNuxtConfig({
  modules: [
    '@katlux/preset-dark'
  ]
})
```

Activate the preset (or layer it over `modern`) in `app.config.ts`:
```ts
export default defineAppConfig({
  katluxToolkit: {
    // Single preset or priority array (leftmost has highest priority)
    activePreset: ['dark', 'modern']
  }
})
```

## Documentation & Changelog

- **Monorepo Repository**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase)
- **Changelog & Migration Guide**: [CHANGELOG.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/CHANGELOG.md)

## License & Trademark Policy

The code in this repository is completely free and open-source under the **Apache 2.0 License** (see [LICENSE](./LICENSE)).
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.

To protect our users from fraud, you may not use the "Katlux" name or logo to brand your own modified forks, derivative works, or malicious distributions without explicit permission. You are, however, completely free to state "Built with Katlux" in your projects!
