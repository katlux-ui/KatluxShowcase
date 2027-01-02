---
name: katlux-presets
description: Complete reference for the Katlux preset and theming system. Covers creating custom presets via the CLI, the fallback/cascade resolution stack, folder structure, CSS variable override patterns, runtime switching, programmatic preset registration, custom SVG icons, and advanced KLayout slot forwarding. Use this skill for any task involving visual theming, design customization, or layout architecture.
---

# Katlux Toolkit: Preset System

Katlux uses a unified **preset** system to allow full visual customization without forking components. Each component has a `*.global.vue` wrapper that delegates rendering to a preset-specific implementation via `usePresetComponent()`.

- [Step-by-step: Creating a Preset from Scratch](creating-a-preset.md)

## Project-Level Configuration

Preset selection and available presets are registered under `katluxToolkit` in `app.config.ts` (Nuxt) or `createKatlux()` (standalone Vue 3 — see [katlux-config](../katlux-config/SKILL.md#standalone-vue-3--vite-installation--configuration)):

```typescript
// Nuxt: app.config.ts
katluxToolkit: {
	presetList: [{ name: 'Default', value: 'default' }],
	activePreset: 'default', // Single preset string or priority array ['dark', 'modern']
}
```

```typescript
// Standalone Vue 3: src/main.ts
import { createKatlux } from '@katlux/toolkit/vue'
import modern from '@katlux/preset-modern/vue'
import dark from '@katlux/preset-dark/vue'

app.use(createKatlux({
	presets: [modern(), dark()],
	katluxToolkit: {
		presetList: [
			{ name: 'Default', value: 'default' },
			{ name: 'Dark over Modern', value: ['dark', 'modern'] },
		],
		activePreset: ['dark', 'modern'],
	},
}))
```

In `vite.config.ts`, pass the corresponding `/vite` descriptors (`katlux({ presets: [modern(), dark()] })`). Switch presets at runtime in **both** Vue 3 and Nuxt using `useKatluxPreset()` (`{ activePreset, presetList, setPreset }`).

## Unified Preset Architecture

> [!IMPORTANT]
> **Any Preset Can Be Token-Only**:
> Katlux does **not** differentiate between "token presets" and "structural template presets".
> - **Any preset can be token-only**: If a preset only defines CSS variables/SCSS in `assets/css-variables.scss` and contains no `components/` directory, it is a token-only preset (e.g., the official `@katlux/preset-dark` package is purely token-based).
> - **Any preset can optionally override components**: Simply add `components/<ComponentName>/<ComponentName>.vue`.
> - All presets share the exact same architecture, directory conventions, and automatic cascading resolution.

---

## Scaffolding a Custom Preset (CLI & MCP Tool)

Katlux preset scaffolding uses a single source of truth (`createPreset` engine). Custom presets can be generated via CLI command or programmatically via Katlux MCP server tool:

### Option A: CLI Tool (`create-preset`)
```bash
# Scaffolding based on another preset (e.g., 'modern'):
npx @katlux/toolkit@alpha create-preset cyber-brand --base=modern

# Scaffolding without a base preset (falls back directly to 'default'):
npx @katlux/toolkit@alpha create-preset cyber-brand
```

### Option B: Model Context Protocol (MCP) Tool (`katlux_scaffold`)
```json
// Call katlux_scaffold tool on katlux MCP server:
{
  "kind": "preset",
  "name": "cyber-brand",
  "base": "modern"
}
```
*The MCP tool calls the core `createPreset` engine directly, returning created file paths, starter CSS tokens, and ready-to-copy `app.config.ts` configuration.*

> [!WARNING]
> **Zero-Copy Fallback Architecture**:
> When a preset is based on another preset via `--base=<base-preset>`, **do NOT copy any files, tokens, or components from the base preset**.
> Katlux resolves presets via a cascading priority stack. Copying base files creates technical debt and prevents upstream improvements. Inheritance is handled exclusively via `activePreset` configuration in `app.config.ts`.

---

## How Presets Are Activated & Fallback Mechanics

### 1. When Based on Another Preset (`--base=<base-preset>`)

Configure `app.config.ts` with a **multiple preset configuration** (array where child preset precedes the base):

```typescript
// app.config.ts
export default defineAppConfig({
	katluxToolkit: {
		presetList: [
			{ name: 'Default', value: 'default' },
			{ name: 'Modern', value: 'modern' },
			{ name: 'Cyber Brand', value: ['cyber-brand', 'modern'] },
		],
		// Priority cascade: cyber-brand -> modern -> default
		activePreset: ['cyber-brand', 'modern'],
	},
})
```
- **Fallback behavior**:
  1. If `cyber-brand` defines a component or token, it is used.
  2. If `cyber-brand` does not define it, it automatically falls back to `modern`.
  3. If `modern` does not define it, it automatically falls back to `default`.

### 2. When No Base Preset is Provided

```typescript
// app.config.ts
export default defineAppConfig({
	katluxToolkit: {
		presetList: [
			{ name: 'Default', value: 'default' },
			{ name: 'Cyber Brand', value: 'cyber-brand' },
		],
		activePreset: 'cyber-brand',
	},
})
```
- Any unspecified token or component automatically falls back directly to the built-in `default` preset.

---

## Override Priority Stack

When `activePreset` is an **array**, presets are applied as a **priority stack** — the **leftmost entry has the highest priority**.

```
activePreset: ['dark', 'modern']
```

Resolution order for each component:
1. **`dark`** preset — if it defines the component, use it. Done.
2. **`modern`** preset — if `dark` did not define the component, check here.
3. **`default`** preset — built-in fallback, always available.

**Visual representation**:
```
┌────────────────────────────────────────────────────────┐
│  activePreset: ['cyber-brand', 'modern']               │
├──────────────┬──────────────────────────┬──────────────┤
│  cyber-brand │  modern                  │  default     │
│  (highest)   │  (base fallback)         │  (lowest)    │
├──────────────┴──────────────────────────┴──────────────┤
│  KButton resolved from:                                │
│   cyber-brand has it? → YES → use cyber-brand's KButton│
│                                                        │
│  KCombobox resolved from:                              │
│   cyber-brand has it? → NO                             │
│   modern has it?      → YES → use modern's KCombobox   │
│                                                        │
│  KCalendar resolved from:                              │
│   cyber-brand → NO, modern → NO                        │
│   → use default's KCalendar                            │
└────────────────────────────────────────────────────────┘
```

---

## Custom Preset Folder Structure

When scaffolded via `create-preset`, the preset is created in `presets/<preset-name>`:

```
presets/
└── cyber-brand/
    ├── assets/
    │   └── css-variables.scss   ← All 22 Katlux design token categories commented out for instant customization
    └── components/              ← Empty scaffold folder ready for optional custom component overrides
```

> [!NOTE]
> **Static CSS Variables File (`assets/css-variables.scss` or `.css`)**:
> Place custom CSS variables in `presets/<preset-name>/assets/css-variables.scss`.
> Scaffolding populates this file with **all Katlux design tokens in commented-out format** across 22 categories.
> `@katlux/toolkit` (Nuxt) and `katlux()` (Vite) **automatically discover and inject** this stylesheet from `presets/<preset-name>/assets/css-variables.scss` (or `src/presets/`, `app/presets/`) — no manual config import required!
> Always scope rules under the space-separated attribute selector `[data-preset~="<preset-name>"]`. Avoid `!important`.

---

## Custom Preset Component File Format

Each component override is a standard Vue 3 SFC located at `presets/<preset-name>/components/<ComponentName>/<ComponentName>.vue`:

```vue
<!-- presets/my-brand/components/KButton/KButton.vue -->
<template lang="pug">
button.KButton.my-brand(:class="buttonClasses" @click="onClick")
  slot
</template>

<script lang="ts" setup>
defineProps<{
  buttonClasses: string | string[] | Record<string, boolean>
  onClick: (e: MouseEvent) => void
  // ... same props as the default KButton template
}>()
</script>

<style lang="scss" scoped>
.KButton.my-brand {
  background: var(--button-bg-primary);
  border-radius: var(--border-radius-md);
  padding: var(--gap-sm) var(--gap-md);
}
</style>
```

> [!NOTE]
> Custom preset component files are **case-sensitive**. The folder name and file name must exactly match the component name (e.g., `KButton/KButton.vue`). Component-level props come from the internal logic layer (`templateProps`).

### Scaffolding a Preset Component Override (MCP Tool: `katlux_scaffold_preset_component`)

Instead of manually inspecting canonical source code, AI agents scaffold compile-safe atomic preset component templates with exact typed contracts via the MCP server:

```json
{
  "component": "KButton",
  "presetName": "my-brand",
  "density": "minimal",
  "format": "pug",
  "writeToDisk": true
}
```
*Features:*
- **Self-contained**: Bundled inside `@katlux/mcp-helper` with zero dependency on `node_modules` or monorepo files.
- **In-Memory or Disk Writes**: Set `writeToDisk: false` to return the code directly to chat for design customization, or `writeToDisk: true` to scaffold to `presets/<preset>/components/<Component>/<Component>.vue`.
- **Non-destructive collision guard**: Skips writing if target file already exists on disk.
- **Contract accuracy**: Guaranteed prop and event contracts matching Katlux's two-tier architecture.
- **Atomic scaffolding**: Scaffolds strictly one component at a time to preserve the Zero-Copy Cascade.

---

### Overriding Data Components in Presets (`KDatatable`, `KDataIterator`)

> [!IMPORTANT]
> **Data Component Architecture Rule for AI Agents & Developers**:
> When creating or overriding data-driven components in a preset (`KDatatable`, `KDataIterator`, or custom virtual tables/grids):
> 1. **Never copy-paste raw virtual scrolling math, row caches, or slice queue algorithms** into the preset component.
> 2. **For `KDatatable` and `KDataIterator`**, their global wrappers (`useKDatatableLogic` and `useKDataIteratorLogic`) own the single `useVirtualDataset` instance and pass all windowing, selection, and controlled pagination state/commands via `templateProps` (`displayRows`, `bindContainerRef`, `onScroll`, `topSpacerHeight`, `bottomSpacerHeight`, `isRowSelected`, `toggleRow`, `handleSelectAll`, `setCurrentPage`, `setPageSize`). Preset components stay purely presentational (DOM markup, CSS variables, slots, ARIA) and bind embedded `KPagination` in controlled mode without `:dataProvider`.
> 3. **For standalone custom virtual lists/grids**, consume `useVirtualDataset` from `#toolkit/composables/useVirtualDataset`.

#### Canonical Presentational Preset Recipe (`KDatatable.vue` in a Preset)

```vue
<template lang="pug">
.k-datatable(
  :ref="props.bindContainerRef"
  @scroll="props.virtualScroll ? props.onScroll($event) : undefined"
  :style="props.virtualScroll ? { ...props.containerCssVars, maxHeight: `${props.viewportHeight}px`, overflowY: 'auto' } : undefined"
)
  table
    thead
      tr
        th(v-if="props.bulkActions?.length")
          KCheckbox(:modelValue="props.isAllSelected" :indeterminate="props.isIndeterminate" @update:modelValue="props.handleSelectAll")
        th(v-for="field in props.visibleFields || props.dpFields" :key="field")
          slot(:name="`header-${field}`" :field="field")
            | {{ props.columnHeaders?.[field] || field }}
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
          slot(:name="`cell-${field}`" :row="row" :value="row[field]")
            | {{ row[field] }}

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

<style lang="scss" scoped>
.k-datatable {
  width: 100%;
  border-collapse: collapse;
  th, td {
    padding: var(--gap-sm) var(--gap-md);
    border-bottom: 1px solid var(--border-color-light);
  }
}
</style>
```

---

## Switching Presets at Runtime

```typescript
const appConfig = useAppConfig()

// Switch to a single preset
appConfig.katluxToolkit.activePreset = 'modern'

// Switch to a preset stack
appConfig.katluxToolkit.activePreset = ['dark', 'modern']
```

> [!WARNING]
> **Container Swapping and Subtree Unmounting in Vue 3**:
> In Vue 3's virtual DOM reconciliation, when a parent component's root template is swapped via `:is="presetComponent"` (which occurs whenever switching to a preset that overrides a structural container component like `KLayout`, `KPanel`, or `KGrid`), Vue treats the template as a completely new component type.
> 
> As a consequence:
> 1. **Component Lifecycle**: The previous container instance and its entire slotted VNode subtree are completely **unmounted** (`onUnmounted` fires for all slotted children) and new instances are mounted.
> 2. **Ephemeral State Loss**: Any reactive state held strictly in local component `ref()` or `reactive()` variables inside slotted components (such as an open accordion index, selected tab index in `KTabs`, or selected row IDs in a `KDatatable`) will reset to their default initial state.
> 3. **Design Contract**: This is an accepted and intended architectural behavior of dynamic preset template swapping in Katlux. Presets favor CSS token customizations for 99% of visual theming (which cause zero DOM unmounting). When a structural Vue template override is applied, template remounting occurs.
> 4. **State Persistence Best Practice**: If an application requires UI state (e.g., active tabs, table selections, filters) to survive dynamic preset switching, that state **must be held in an external state store** (such as **Pinia** or Nuxt's `useState()`), or synchronized to URL query parameters, rather than kept solely in ephemeral local component refs.

---

## Programmatic Preset Registration (`registerPresetComponents`)

For multi-tenant SaaS whitelabeling or runtime-loaded micro-frontends:

```typescript
import { registerPresetComponents } from '@katlux/toolkit'
import AcmeButton from './AcmeButton.vue'

// 1. Synchronous components (pre-bundled tenant themes):
registerPresetComponents('tenantAcme', {
  './components/KButton/KButton.vue': AcmeButton
})

// 2. Dynamic asynchronous loaders (code-split on demand):
registerPresetComponents('tenantBeta', {
  './components/KButton/KButton.vue': () => import('./BetaButton.vue')
})
```

---

## Custom and On-Demand SVG Iconography (`registerSvgIcon`)

```typescript
import { registerSvgIcon } from '@katlux/toolkit'

// Synchronous custom SVG:
registerSvgIcon('custom-badge', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>')

// Dynamic asynchronous loader (fetches on-demand when rendered):
registerSvgIcon('heavy-logo', () => fetch('/icons/logo.svg').then(r => r.text()))
```

---

## Built-in Preset Packages

| Preset Value | Package | Description |
| --- | --- | --- |
| `'default'` | _(built into `@katlux/toolkit`)_ | The baseline preset; always available as a final fallback |
| `'modern'` | `@katlux/preset-modern` | Clean modern design with gradients and smooth animations |
| `'dark'` | `@katlux/preset-dark` | Sleek dark mode styling |

```bash
npm install @katlux/preset-modern@alpha
npm install @katlux/preset-dark@alpha
```

Both preset packages export package-level types (including `ModuleOptions` and, for `@katlux/preset-modern`, component props/emits contracts) from their root `types.ts` via `@katlux/preset-modern/types` and `@katlux/preset-dark/types`.

---

## Custom Layout Presets & Dynamic Slot Forwarding (`KLayout`)

`KLayout.global.vue` dynamically iterates over all slots provided by the consumer:
```pug
component(:is="presetComponent" v-bind="$attrs")
  template(v-for="(_, slot) in $slots" #[slot]="scope")
    slot(:name="slot" v-bind="scope")
```
This means custom presets can introduce any custom slots (e.g., `#toolbar`, `#statusbar`, `#banner`, `#right-drawer`) without modifying `@katlux/toolkit`.

### Example Custom KLayout Preset
```vue
<!-- presets/my-brand/components/KLayout/KLayout.vue -->
<template lang="pug">
.my-brand-layout
  .banner(v-if="$slots.banner")
    slot(name="banner")
  header.header(v-if="$slots.header")
    slot(name="header")
  nav.toolbar(v-if="$slots.toolbar")
    slot(name="toolbar")
  .body
    aside(v-if="$slots.aside")
      slot(name="aside")
    main
      slot(name="main")
    aside.drawer(v-if="$slots['right-drawer']")
      slot(name="right-drawer")
  footer(v-if="$slots.footer")
    slot(name="footer")
  .statusbar(v-if="$slots.statusbar")
    slot(name="statusbar")
</template>
```

### Modular Structure & Subcomponent Switching in `KLayout`

For significantly different layout structures, create modular subcomponents:

```
presets/my-brand/components/KLayout/
├── KLayout.vue               <-- Main preset switcher
└── structures/
    ├── LayoutStandard.vue    <-- Header + Sidebar + Main + Footer
    ├── LayoutDashboard.vue   <-- Grid + Toolbar + Right drawer
    └── LayoutCanvas.vue      <-- Fullscreen clean canvas
```

```vue
<!-- presets/my-brand/components/KLayout/KLayout.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from '#app'
import LayoutStandard from './structures/LayoutStandard.vue'
import LayoutDashboard from './structures/LayoutDashboard.vue'
import LayoutCanvas from './structures/LayoutCanvas.vue'

const props = defineProps<{
  structure?: 'standard' | 'dashboard' | 'canvas'
}>()

const route = useRoute()

const activeStructure = computed(() => {
  const mode = props.structure || route.meta.layoutStructure
  if (mode === 'dashboard') return LayoutDashboard
  if (mode === 'canvas') return LayoutCanvas
  return LayoutStandard
})
</script>

<template>
  <component :is="activeStructure">
    <template v-for="(_, slot) in $slots" #[slot]="scope">
      <slot :name="slot" v-bind="scope" />
    </template>
  </component>
</template>
```

---

## Presetting Composables

### `usePresetComponent(name, defaultComponent)`
Resolves which preset component implementation to render for a given component name across the active preset cascade. Used internally by all global components.
- **Fast-path**: Evaluates `'default'` preset synchronously with zero glob scanning or iterations.
- **Instance Caching**: Caches `defineAsyncComponent` instances in a module-level `Map` to preserve component identity and avoid re-wrapping across re-renders.
- **Synchronous & Asynchronous Support**: Accepts both pre-bundled Vue component objects (zero async suspense boundary overhead) and dynamic loader functions registered via `registerPresetComponents`.

### `useTemplate(options)`
Reactive template resolution for components.
```typescript
const { metadata, isCustomTemplate, templateName, refreshTemplate } = useTemplate({
  componentName: 'KButton',
  fallbackToDefault: true
})
```

---

## Preset DOM & Component Integration Contracts

Custom preset components (`.vue`) are free to use any HTML structure, custom element tags, Tailwind/utility classes, or multi-root fragments without keeping default CSS classes (e.g., `.modal-portal`, `.KCalendarMonth`, `.KTextbox`). To integrate cleanly with `@katlux/toolkit` logic layers (`*.logic.ts`) and form helpers (`useKatluxForm`), custom presets should observe the following component contracts:

### 1. Imperative Focus Exposure (`defineExpose({ focus })`)
- **`KTextbox` / `KCombobox`**: Expose `focus()` via `defineExpose({ focus })` on preset templates so parent components (such as `KComboboxList` focusing its filter `KTextbox`) and `useKatluxForm` (`focusTarget()`) can move focus without querying internal `<input>` elements or relying on single-root `.$el`.
- When a custom preset does not expose `focus()`, `focusTarget()` falls back safely across single-root and multi-root fragment DOM nodes.

### 2. Modal Teleport Host (`KModal` & `modalId`)
- **`KModal`** injects/provides a unique `modalPortalId` string to descendants and passes `modalId` as a prop to its preset template.
- Render an element with `:id="modalId"` (no `.modal-portal` CSS class required) inside custom `KModal` templates so nested overlays (`KDropdown`, `KContextMenu`) teleport inside the modal's top-layer `<dialog>` stacking context.
- If a custom `KModal` omits an element with `id === modalId`, `resolveModalTeleportTarget()` automatically falls back to `'body'` rather than mounting into a missing selector.

### 3. Overlay Geometry & Event Fallbacks (`KDropdown`, `KContextMenu`, `KTooltip`)
- **`KDropdown` (`anchorEl`)** & **`KContextMenu` (`target`)**: Accept a raw `Element`, `Ref`, or Vue `ComponentPublicInstance` (single-root or multi-root fragment); `resolveElement()` / `resolveElements()` unwraps all roots cleanly and guards missing elements or SSR environments (`typeof document === 'undefined'`).
- **`KContextMenu`**: Bind `@contextmenu="onContextMenu"` in custom presets directly (emitting `registerSourceRef` is optional). Intentional dismissals (`closeMenu()`) increment the reactive `focusRequestId` prop so presets restore focus without inspecting `document.activeElement` containment on outside clicks.
- **`KTooltip`**: Bind `@mouseenter="showTooltip($event)"` / `@mouseleave="hideTooltip"` in custom presets; omitting `registerWrapperRef` falls back safely to `event.currentTarget`.

### 4. Reactive Composite & Input Controls (`KCalendarMonth`, `KGantt`, `KTree`, `KMaskTextbox`, `KSlider`, `KRangeSlider`)
- **`KCalendarMonth`**: `KCalendarMonth.logic.ts` updates reactive `focusedDay` and increments `focusRequestId` on arrow key navigation without querying DOM nodes; presets watch `focusRequestId` to focus their own day elements across any table/grid nesting.
- **`KGantt` (`KGanttTimeline`)**: `KGanttTimeline` emits `@timeline-panstart` on cell mousedown (with `.stop` on task bars), passes `wrapperWidth` as a number in `@task-dragstart`, and passes the click event in `@task-click`, eliminating `.closest()` DOM queries and capture-phase DOM click listeners in `KGantt`.
- **`KTree` (`KTreeNodeItem`)**: `KTree` increments reactive `focusRequestId` and passes it to `KTreeNodeItem` (which focuses its own node ref when `isFocused` is true) instead of querying `.tree-node[data-node-id="..."]`.
- **`KMaskTextbox`, `KSlider`, `KRangeSlider`**: `KMaskTextbox.logic.ts` validates date/time pattern segments (`DD`, `MM`, `HH`, `mm`, `ss`) purely on string values without `@beforeinput` / `HTMLInputElement` inspection; `KSlider` and `KRangeSlider` use `v-model.number` computed bindings without `HTMLElement` track-click or `HTMLInputElement` casts.

### 5. Block Package Components (`@katlux/block-charts`, `@katlux/block-ecommerce`)
- All block components (`KAreaChart`, `KBarChart`, `KHeatMap`, `KLineChart`, `KPieChart`, `KScatterChart`, `KProductList`, `KProductListItem`) expose `*.global.vue` wrappers that delegate rendering via `usePresetComponent('<ComponentName>', DefaultComponent)`.
- Custom presets can override any block component via `registerPresetComponents()` (keyed as `./components/<Name>/<Name>.vue`, `<Name>`, or `<Name>.vue`) without breaking props, emits, slots, or exposed imperative methods (`reload`, `exportPng`, `exportSvg`, and `zoomIn`/`zoomOut`/`resetZoom` on zoomable charts).
- Block stylesheets consume standard Katlux design tokens (`--background-color`, `--background-color-light`, `--background-color-medium`, `--background-color-dark`, `--font-color-heading`, `--font-color-secondary`, `--font-color-light`, `--primary-500`, `--error-color`, `--border-color-light`, `--border-color-medium`, `--border-radius-sm`, `--border-radius-md`, `--shadow-md`, `--gap-sm`, `--gap-md`, `--font-size-xs`, `--font-size-sm`, `--font-size-md`, `--transition-fast`, `--transition-normal`).


