# Creating a Custom Katlux Preset from Scratch

This guide details how to create and maintain a custom preset in a Katlux project from scratch, covering both **project-level presets** (in Vue 3 + Vite or Nuxt applications) and **reusable standalone npm preset packages**.

---

## 1. Overview of Katlux Presets

Katlux presets are designed around a **zero-copy, cascading fallback** architecture:
- **Token-Only by default**: Over 90% of theming is handled purely through CSS custom properties without modifying component templates.
- **Selective Component Overrides**: You only create component templates (`.vue` files) for the specific components you want to restructure or customize beyond CSS.
- **Automatic Fallback Cascade**: Any token or component not defined in your preset automatically cascades back to the base preset (e.g. `modern`) or the built-in `default` preset.

---

## 2. Quick Scaffolding

### Option A: Using the CLI
Run the `create-preset` command from the root of your project:

```bash
# Based on 'modern' preset
npx @katlux/toolkit@alpha create-preset my-brand --base=modern

# Or without a base (falls back directly to 'default')
npx @katlux/toolkit@alpha create-preset my-brand
```

### Option B: Using the MCP Tool
If you have Katlux MCP installed:
```json
{
  "name": "my-brand",
  "base": "modern"
}
```
Tool: `katlux_create_preset`

---

## 3. Directory Structure

A project preset lives in the `presets/` folder at your project root:

```text
presets/
└── my-brand/
    ├── assets/
    │   └── css-variables.scss       # Design tokens scoped to the preset
    └── components/                  # Optional component template overrides
        ├── KButton/
        │   └── KButton.vue
        └── KLayout/
            └── KLayout.vue
```

> [!NOTE]
> `@katlux/toolkit` (Nuxt) and `katlux()` (Vite) **automatically discover and inject** stylesheets found in `presets/<preset-name>/assets/css-variables.scss` (or `.css`), including `src/presets/` and `app/presets/`. No manual config import is required.

---

## 4. Step 1: Defining Design Tokens (`css-variables.scss`)

All CSS custom properties must be scoped to the preset's attribute selector: `[data-preset~="<preset-name>"]`.

```scss
/* presets/my-brand/assets/css-variables.scss */

[data-preset~="my-brand"] {
  /* 1. Brand Colors */
  --primary-50: #eef2ff;
  --primary-500: #6366f1;
  --primary-600: #4f46e5;
  --primary-700: #4338ca;

  /* 2. Surfaces & Backgrounds */
  --bg-primary: #ffffff;
  --bg-secondary: #f8fafc;
  --border-color: #e2e8f0;

  /* 3. Typography & Spacing */
  --font-family-base: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  --border-radius-sm: 6px;
  --border-radius-md: 10px;
  --border-radius-lg: 16px;

  /* 4. Component-Specific Tokens */
  --button-padding: 0.625rem 1.25rem;
  --button-radius: var(--border-radius-md);
  --button-bg-primary: var(--primary-500);
  --button-color-primary: #ffffff;
}
```

> [!TIP]
> Always use `[data-preset~="my-brand"]` (space-separated attribute selector) to support preset stacks like `activePreset: ['my-brand', 'dark']`. Avoid using `!important`.

---

## 5. Step 2: Overriding Component Templates (Optional)

You only need to add components if you want to alter the DOM structure, replace internal sub-elements, or customize behavior beyond CSS variables.

### Folder and Naming Conventions
- Component overrides are **case-sensitive**.
- The path must follow: `presets/<preset-name>/components/<ComponentName>/<ComponentName>.vue`.
- Example: `presets/my-brand/components/KButton/KButton.vue`.

### Writing a Component Template
Use the component's logic props and standard slots.

```vue
<!-- presets/my-brand/components/KButton/KButton.vue -->
<template lang="pug">
button.KButton.my-brand(
  :type="type"
  :class="[buttonClasses, customClasses]"
  :disabled="disabled || loading"
  @click="handleClick"
)
  span.k-spinner(v-if="loading")
  slot(name="prefix")
  slot
  slot(name="suffix")
</template>

<script lang="ts" setup>
interface ButtonProps {
  type?: 'button' | 'submit' | 'reset'
  buttonClasses?: string | string[] | Record<string, boolean>
  disabled?: boolean
  loading?: boolean
  customClasses?: string
  handleClick?: (e: MouseEvent) => void
}

withDefaults(defineProps<ButtonProps>(), {
  type: 'button',
  disabled: false,
  loading: false
})
</script>

<style lang="scss" scoped>
.KButton.my-brand {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--gap-sm, 0.5rem);
  padding: var(--button-padding);
  border-radius: var(--button-radius);
  font-family: var(--font-family-base);
  transition: all 0.2s ease-in-out;

  &:hover:not(:disabled) {
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(99, 102, 241, 0.25);
  }
}
</style>
```

### Overriding Data Components (`KDatatable`, `KDataIterator`)
When overriding `KDatatable` or `KDataIterator` in your preset, **never copy-paste virtual scroll math, page slice queuing, or row caching**. `useKDatatableLogic` and `useKDataIteratorLogic` provide all windowing, selection, and controlled pagination state/commands via `templateProps`, so your preset stays purely presentational (and for standalone custom virtual views, consume `useVirtualDataset` from `#toolkit/composables/useVirtualDataset`):

```vue
<!-- presets/my-brand/components/KDatatable/KDatatable.vue -->
<template lang="pug">
.KDatatable.my-brand-datatable(:ref="props.bindContainerRef" @scroll="props.virtualScroll ? props.onScroll($event) : undefined" :style="props.virtualScroll ? { ...props.containerCssVars, maxHeight: `${props.viewportHeight}px`, overflowY: 'auto' } : undefined")
  table
    thead
      tr
        th(v-if="props.bulkActions?.length")
          KCheckbox(:modelValue="props.isAllSelected" :indeterminate="props.isIndeterminate" @update:modelValue="props.handleSelectAll")
        th(v-for="field in props.visibleFields || props.dpFields" :key="field")
          slot(:name="`header-${field}`" :field="field") {{ props.columnHeaders?.[field] || field }}
    tbody
      tr.spacer-top(v-if="props.virtualScroll && props.topSpacerHeight > 0")
        td(:colspan="colSpan" :style="{ height: `${props.topSpacerHeight}px`, padding: 0 }")
      tr(
        v-for="(row, idx) in props.displayRows"
        :key="props.getRowKey(row, idx)"
        :class="{ 'is-selected': props.isRowSelected(row) }"
      )
        td(v-if="props.bulkActions?.length")
          KCheckbox(:modelValue="props.isRowSelected(row)" :indeterminate="props.isRowIndeterminate(row)" @update:modelValue="props.toggleRow(row)")
        td(v-for="field in props.visibleFields || props.dpFields" :key="field")
          slot(:name="`cell-${field}`" :row="row" :value="row[field]") {{ row[field] }}
      tr.spacer-bottom(v-if="props.virtualScroll && props.bottomSpacerHeight > 0")
        td(:colspan="colSpan" :style="{ height: `${props.bottomSpacerHeight}px`, padding: 0 }")
  KPagination(
    v-if="!props.virtualScroll"
    :currentPage="props.currentPage"
    :pageSize="props.effectivePageSize"
    :totalItems="props.dpRowCount"
    :urlPageParam="props.urlPageParam"
    @update:currentPage="props.setCurrentPage"
    @update:pageSize="props.setPageSize"
  )
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ADataProvider, IKDatatableAction, TDataRow } from '@katlux/providers'

const props = withDefaults(defineProps<{
  dataProvider: ADataProvider
  visibleFields?: string[] | null
  bulkActions?: IKDatatableAction[]
  columnHeaders?: Record<string, string>
  virtualScroll?: boolean
  viewportHeight?: number
  urlPageParam?: string
  currentPage?: number
  effectivePageSize?: number
  dpRowCount?: number
  dpFields?: string[]
  displayRows?: TDataRow[]
  topSpacerHeight?: number
  bottomSpacerHeight?: number
  containerCssVars?: Record<string, string>
  getRowKey?: (row: TDataRow | object | string | number, index: number) => string | number
  isRowSelected?: (row: TDataRow | object | string | number) => boolean
  isRowIndeterminate?: (row: TDataRow | object | string | number) => boolean
  isAllSelected?: boolean
  isIndeterminate?: boolean
  handleSelectAll?: () => void
  toggleRow?: (row: TDataRow | object | string | number) => void
  bindContainerRef?: (el: unknown) => void
  onScroll?: (e: Event | UIEvent) => void
  setCurrentPage?: (page: number) => void
  setPageSize?: (size: number) => void
}>(), {
  visibleFields: null,
  bulkActions: () => [],
  virtualScroll: false,
  viewportHeight: 500,
  currentPage: 1,
  effectivePageSize: 10,
  dpRowCount: 0,
  dpFields: () => [],
  displayRows: () => [],
  topSpacerHeight: 0,
  bottomSpacerHeight: 0,
  containerCssVars: () => ({}),
  getRowKey: (_row: TDataRow | object | string | number, index: number) => index,
  isRowSelected: () => false,
  isRowIndeterminate: () => false,
  isAllSelected: false,
  isIndeterminate: false,
  handleSelectAll: () => {},
  toggleRow: () => {},
  bindContainerRef: () => {},
  onScroll: () => {},
  setCurrentPage: () => {},
  setPageSize: () => {}
})

const colSpan = computed(() => (props.visibleFields || props.dpFields || []).length + (props.bulkActions?.length ? 1 : 0))
</script>
```

---

## 6. Step 3: Registering & Activating the Preset (`app.config.ts` / `createKatlux()`)

Enable your preset in your project's `app.config.ts` (Nuxt) or `createKatlux({ katluxToolkit })` in `src/main.ts` (standalone Vue 3 — same config shape). Switch presets at runtime in either framework with `useKatluxPreset()`:

### A. When Based on Another Preset (e.g. `modern`)
```typescript
// Nuxt: app.config.ts
export default defineAppConfig({
  katluxToolkit: {
    presetList: [
      { name: 'Default', value: 'default' },
      { name: 'Modern', value: 'modern' },
      { name: 'My Brand', value: ['my-brand', 'modern'] }
    ],
    // Priority: my-brand -> modern -> default
    activePreset: ['my-brand', 'modern']
  }
})

// Standalone Vue 3: src/main.ts
app.use(createKatlux({
  presets: [modern()],
  katluxToolkit: {
    presetList: [
      { name: 'Default', value: 'default' },
      { name: 'Modern', value: 'modern' },
      { name: 'My Brand', value: ['my-brand', 'modern'] }
    ],
    activePreset: ['my-brand', 'modern']
  }
}))
```

### B. When Standalone (Direct Fallback to `default`)
```typescript
// app.config.ts
export default defineAppConfig({
  katluxToolkit: {
    presetList: [
      { name: 'Default', value: 'default' },
      { name: 'My Brand', value: 'my-brand' }
    ],
    activePreset: 'my-brand'
  }
})
```

---

## 7. Creating an Installable NPM Preset Package

If you are developing a standalone preset package (e.g. `@my-org/katlux-preset-corp`):

### 1. Package Directory Structure
```text
katlux-preset-corp/
├── package.json
├── src/
│   ├── module.ts                 # Nuxt module definition
│   └── runtime/
│       ├── assets/
│       │   └── css-variables.scss
│       ├── components/
│       │   └── KButton/KButton.vue
│       └── plugin.ts             # Runtime component registration
```

### 2. Runtime Plugin (`src/runtime/plugin.ts`)
Register component loaders using `registerPresetComponents`:

```typescript
import { defineNuxtPlugin } from '#app'
// @ts-ignore
import { registerPresetComponents } from '#imports'

export default defineNuxtPlugin(() => {
  const loaders = {
    './components/KButton/KButton.vue': () => import('./components/KButton/KButton.vue')
  }

  if (typeof registerPresetComponents === 'function') {
    registerPresetComponents('corp', loaders)
  }
})
```

### 3. Nuxt Module (`src/module.ts`) & Standalone Vue 3 / Vite Entries (`src/vite.ts`, `src/vue.ts`)
Export `"."` (Nuxt module), `"./vite"` (returning `IKatluxVitePreset`), and `"./vue"` (returning `IKatluxVuePreset`) from `package.json` so your preset works in both Nuxt 3 and standalone Vue 3 + Vite without requiring `@nuxt/kit` in CSR apps:

```typescript
// src/vue.ts
import type { IKatluxVuePreset } from '@katlux/toolkit/types'
import { corpComponentLoaders } from './runtime/loaders'

export function corp(): IKatluxVuePreset {
  return { name: 'corp', loaders: corpComponentLoaders }
}
export default corp
```

```typescript
import { defineNuxtModule, createResolver, addPlugin } from '@nuxt/kit'

export default defineNuxtModule({
  meta: {
    name: '@my-org/katlux-preset-corp',
    configKey: 'katluxPresetCorp'
  },
  setup(options, nuxt) {
    const resolver = createResolver(import.meta.url)

    // Automatically inject CSS variables
    nuxt.options.css = nuxt.options.css || []
    nuxt.options.css.push(resolver.resolve('./runtime/assets/css-variables.scss'))

    // Register runtime plugin
    addPlugin(resolver.resolve('./runtime/plugin'))
  }
})
```

---

### 4. Build, Link & Verify (Local Workspace / Monorepo Packages)
When adding a new preset package inside a monorepo workspace (before running `nuxt build` or `npm run build:showcase`):

```bash
# 1. Build the new preset package
npm run build -w @my-org/katlux-preset-corp

# 2. Link the new workspace package so Nuxt/Vite can resolve it
npm install

# 3. Build the consuming app / showcase
npm run build:showcase
```

> [!IMPORTANT]
> Skipping `npm install` after creating a new workspace preset package causes Nuxt module resolution to fail with `Could not load <package-name>. Is it installed?`.

---

## 8. Best Practices Checklist

- [ ] **Do not copy entire base presets**: Only write tokens you intend to customize. Let uncustomized tokens fall back.
- [ ] **Scope to `[data-preset~="name"]`**: Avoid unscoped root styles or `!important`.
- [ ] **Prefer shared tokens over global selector overrides in `index.scss`**: Customize buttons, panels, and inputs via `--button-*`, `--panel-*`, and `--input-*` tokens in `css-variables.scss` so preset stacking (e.g., `['flat', 'old-school']`) cascades cleanly without specificity ties or style bleed.
- [ ] **Do not double-dilute panel opacity**: Keep `--panel-bg-default` a solid color (e.g. `#ffffff`) when using `--panel-bg-opacity` (e.g. `0.65`), because `KPanel` mixes them with `color-mix()`.
- [ ] **Preserve logic and props**: When overriding a component template, maintain the props and slot signatures exposed by the component logic layer.
- [ ] **Persist dynamic UI state externally**: Switching presets with structural component overrides causes container unmounting; keep transient state (active tabs, table selections) in Pinia or URL query params.
