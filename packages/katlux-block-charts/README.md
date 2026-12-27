# @katlux/block-charts

[![npm version](https://img.shields.io/badge/version-0.1.1--alpha.127-orange.svg)](https://www.npmjs.com/package/@katlux/block-charts)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)

Pre-built, responsive charting block components for the Katlux UI toolkit, powered by `@katlux/providers`.

> **Alpha Software:** This package is currently in public alpha (`@alpha` dist-tag). APIs and components may evolve between releases. Always install using `@alpha`.

## Installation

```bash
npm install @katlux/block-charts@alpha
```

Register the module in `nuxt.config.ts` alongside `@katlux/toolkit`:
```ts
export default defineNuxtConfig({
  modules: [
    '@katlux/toolkit',
    '@katlux/block-charts'
  ]
})
```

## Included Components

- `KLineChart`: Multi-series line chart with zoom, pan, interactive hit-testing, and hover tooltips.
- `KAreaChart`: Stacked/layered area chart with smooth interpolation and dynamic DPR canvas rendering.
- `KBarChart`: Grouped and stacked bar chart supporting negative baselines.
- `KPieChart`: Donut/pie chart with animated segments and interactive legends.
- `KScatterChart`: High-volume scatter plot with axis scaling and timestamp precomputation.
- `KHeatMap`: Matrix heat map supporting custom color scales and 3/6-digit hex colors.

## Documentation & Changelog

- **Monorepo Repository**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase)
- **Changelog & Migration Guide**: [CHANGELOG.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/CHANGELOG.md)

## License & Trademark Policy

The code in this repository is completely free and open-source under the **Apache 2.0 License** (see [LICENSE](./LICENSE)).
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.

To protect our users from fraud, you may not use the "Katlux" name or logo to brand your own modified forks, derivative works, or malicious distributions without explicit permission. You are, however, completely free to state "Built with Katlux" in your projects!

