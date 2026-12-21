# @katlux/preset-modern

[![npm version](https://img.shields.io/badge/version-0.1.1--alpha.125-orange.svg)](https://www.npmjs.com/package/@katlux/preset-modern)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)

Modern design preset and CSS custom property overrides for `@katlux/toolkit` components.

> **Alpha Software:** This package is currently in public alpha (`@alpha` dist-tag). APIs and styling tokens may evolve between releases. Always install using `@alpha`.

## Installation

### Option 1: Using Nuxt CLI (Recommended)
```bash
npx nuxi module add @katlux/preset-modern@alpha
```

### Option 2: Manual Installation
1. Install via npm (automatically provisions `@katlux/toolkit` and `@katlux/providers`):
   ```bash
   npm install @katlux/preset-modern@alpha
   ```

2. Register the module in `nuxt.config.ts`:
   ```ts
   export default defineNuxtConfig({
     modules: [
       '@katlux/preset-modern'
     ]
   })
   ```

3. Activate the preset in `app.config.ts`:
   ```ts
   export default defineAppConfig({
     katluxToolkit: {
       activePreset: 'modern'
     }
   })
   ```

## Features

- **Full Component Coverage**: Provides styled templates and CSS token overrides across Katlux components (`KButton`, `KCheckbox`, `KRadiobox`, `KCombobox`, `KDatatable`, `KDataIterator`, `KDatePicker`, `KDateTimePicker`, `KModal`, `KPanel`, `KTabs`, `KTextbox`, `KTextarea`, `KTree`, `KTreeView`, `KGantt`, and more).
- **Composable Preset Cascade**: Uses `[data-preset~="modern"]` attribute selectors without `!important`, allowing seamless runtime switching and layering (e.g. `activePreset: ['dark', 'modern']`).
- **Virtualization Parity**: `KDatatable` and `KDataIterator` share `useVirtualDataset` for consistent sticky headers, row heights, and selection behavior.

## Documentation & Changelog

- **Monorepo Repository**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase)
- **Changelog & Migration Guide**: [CHANGELOG.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/CHANGELOG.md)

## License & Trademark Policy

The code in this repository is completely free and open-source under the **Apache 2.0 License** (see [LICENSE](./LICENSE)).
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.

To protect our users from fraud, you may not use the "Katlux" name or logo to brand your own modified forks, derivative works, or malicious distributions without explicit permission. You are, however, completely free to state "Built with Katlux" in your projects!
