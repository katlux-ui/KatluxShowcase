# @katlux/block-ecommerce

[![npm version](https://img.shields.io/badge/version-0.1.1--alpha.127-orange.svg)](https://www.npmjs.com/package/@katlux/block-ecommerce)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)

Pre-built eCommerce UI block components for the Katlux UI toolkit, integrated with `@katlux/providers`.

> **Alpha Software:** This package is currently in public alpha (`@alpha` dist-tag). APIs and components may evolve between releases. Always install using `@alpha`.

## Installation

```bash
npm install @katlux/block-ecommerce@alpha
```

Register the module in `nuxt.config.ts` alongside `@katlux/toolkit`:
```ts
export default defineNuxtConfig({
  modules: [
    '@katlux/toolkit',
    '@katlux/block-ecommerce'
  ]
})
```

## Included Components

- `KProductList`: Responsive paginated or virtual-scrolled product catalog supporting `'grid'` and `'list'` layouts, custom slots (`#default`, `#loading`, `#empty`), `urlPageParam` routing sync, and pure Vue 3 `@update:currentPage` / `@update:pageSize` events.
- `KProductListItem`: Product card renderer with locale-aware currency formatting, placeholder fallback, and configurable `rowActions`.

## Documentation & Changelog

- **Monorepo Repository**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase)
- **Changelog & Migration Guide**: [CHANGELOG.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/CHANGELOG.md)

## License & Trademark Policy

The code in this repository is completely free and open-source under the **Apache 2.0 License** (see [LICENSE](./LICENSE)).
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.

To protect our users from fraud, you may not use the "Katlux" name or logo to brand your own modified forks, derivative works, or malicious distributions without explicit permission. You are, however, completely free to state "Built with Katlux" in your projects!

