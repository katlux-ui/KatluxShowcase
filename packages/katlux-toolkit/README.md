# @katlux/toolkit

Core UI toolkit and components for the Katlux framework.

## Setup

Katlux is built to be a zero-configuration UI toolkit for Nuxt 3. You only need to install a Katlux preset, and the core toolkit will be automatically installed and configured for you!

### Option 1: Automatic Installation (Recommended)
Use the Nuxt CLI to automatically install the preset and add it to your `nuxt.config.ts` in one atomic step:
```bash
npx nuxi module add @katlux/preset-modern@alpha
```

### Option 2: Manual Installation
1. Install the preset package via your favorite package manager:
```bash
npm install @katlux/preset-modern@alpha
```
*(This automatically installs `@katlux/toolkit@alpha` and data providers under the hood)*

2. Add the module to your `nuxt.config.ts`:
```ts
export default defineNuxtConfig({
  modules: [
    '@katlux/preset-modern'
  ]
})
```

That's it! Katlux will now automatically:
- Globally register all component auto-imports (e.g. `<KButton>`)
- Inject necessary SCSS variables
- Configure TypeScript properly so your IDE understands the components

## Developer Guide

For full documentation and repository access:
- **Developer Guide & Repository**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase) *(We will open source it soon)*

## Attributions

This project includes SVG icons from [Lucide](https://lucide.dev/), which are licensed under the ISC License. See the `NOTICE` file for more details.

## License & Trademark Policy

The code in this repository is completely free and open-source under the Apache 2.0 License. 
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project. 

To protect our users from fraud, you may not use the "Katlux" name or logo to brand your own modified forks, derivative works, or malicious distributions without explicit permission. You are, however, completely free to state "Built with Katlux" in your projects!