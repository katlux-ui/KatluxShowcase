# Katlux UI Showcase & Monorepo

Katlux is a modern, high-performance UI toolkit and framework for Nuxt 3 applications.

## Packages

| Package | Version | Description | Install Command |
| --- | --- | --- | --- |
| `@katlux/toolkit` | `0.1.0-alpha.85` | Core UI toolkit, components, and module | `npm install @katlux/toolkit@alpha` |
| `@katlux/providers` | `0.1.0-alpha.81` | Data providers, client-side caching & state | `npm install @katlux/providers@alpha` |
| `@katlux/preset-modern` | `0.1.0-alpha.74` | Modern design preset & styling variables | `npm install @katlux/preset-modern@alpha` |
| `@katlux/preset-dark` | `0.1.0-alpha.5` | Dark mode preset | `npm install @katlux/preset-dark@alpha` |
| `@katlux/block-charts` | `0.1.0-alpha.74` | Pre-built charting block components | `npm install @katlux/block-charts@alpha` |
| `@katlux/block-ecommerce` | `0.1.0-alpha.74` | Pre-built eCommerce block components | `npm install @katlux/block-ecommerce@alpha` |

## Quick Start

1. Install the core toolkit:
   ```bash
   npm install @katlux/toolkit@alpha
   ```

2. Register the module in `nuxt.config.ts`:
   ```ts
   export default defineNuxtConfig({
     modules: ['@katlux/toolkit']
   })
   ```

## Developer Guide & Repository

For in-depth monorepo setup, contributing, and local development guides, visit the official Developer's Guide:
- **GitHub Repository & Developer Guide**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase)
- **Interactive Showcase**: Run `npm run dev` in this monorepo to view component documentation and live examples.

## License & Trademark Policy

The code in this repository is completely free and open-source under the **Apache 2.0 License**. 
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.

