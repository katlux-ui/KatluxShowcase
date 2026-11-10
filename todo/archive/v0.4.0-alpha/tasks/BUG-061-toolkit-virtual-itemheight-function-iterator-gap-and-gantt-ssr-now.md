# [BUG-061] Toolkit Virtual Scroll Dynamic `itemHeight`, Sticky Header Offset, `KDataIterator` `gap` Prop, Preset `sideEffects`, and `KGantt` SSR Hydration

- **Status**: `[x] CLOSED`
- **Priority**: `P2`
- **Package**: `@katlux/toolkit`, `@katlux/preset-modern`, `@katlux/preset-dark`
- **Created**: `2026-11-08`

## 1. Summary & Context

Auditing Section B8, Section B10 ("Partially open from Sept 25"), and Section D1 of the engineering report against the current codebase identified five remaining toolkit and preset issues:

1. **Dynamic `itemHeight` function `(item, index) => number` is not exposed on component props and fails when wrapped in a `ComputedRef`**:
   - [`useVirtualScroll.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/composables/useVirtualScroll.ts#L11) supports `itemHeight?: number | Ref<number> | ((item: T, index: number) => number)`.
   - However, `KDatatable`, `KDataIterator`, `KTree`, `KTreeView`, and `KGantt` only type `itemHeight?: number` in their props.
   - Worse, [`KDatatable.vue`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue#L209) passes `itemHeight: computed(() => props.itemHeight || 40)` to `useVirtualDataset`. Inside [`useVirtualScroll.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/composables/useVirtualScroll.ts#L81-L87) and [`L144`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/composables/useVirtualScroll.ts#L144), `typeof options.itemHeight === 'function'` is checked **without calling `unref(options.itemHeight)` first**, so a function passed through a `ComputedRef` or `Ref` is never detected as a dynamic height callback and falls back to `40`!
2. **`KDataIterator` still hardcodes `+ 10` gap in pitch calculation and lacks a `gap` prop**:
   - In [`KDataIterator.vue`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue#L125-L127), `effectivePitchHeight` is still hardcoded as `return (props.itemHeight || 60) + 10`, and neither `KDataIterator.global.vue` nor `KDataIterator.vue` exposes a `gap?: number` prop to synchronize virtual pitch math with `--component-gap` / `--grid-gap` (`L205`).
3. **`KGantt` `baseNow = Date.now()` in `setup` causes SSR/Client hydration timestamp mismatch**:
   - In [`KGantt.logic.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/components/KGantt/KGantt.logic.ts#L213), `const baseNow = Date.now()` is evaluated during SSR on the server and re-evaluated at a later millisecond on the client during hydration when `startDate`/`endDate` are not explicitly passed, causing `globalDateRange.start` and `globalDateRange.end` to differ between SSR HTML and client hydration.
4. **Sticky header offset (`theadStickyOffset`) uses `itemHeight` prop instead of measured `thead` height, and `useVirtualDataset` uses a `deep: true` watcher on filter/sort**:
   - In [`useVirtualDataset.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts#L639), `theadStickyOffset` is a static number (`options.theadStickyOffset ?? 40`) rather than dynamically measuring `containerRef.value?.querySelector('thead')?.offsetHeight` when scrolling focused rows into view.
   - In [`useVirtualDataset.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts#L431-L433), `watch([dpBridge.filter, dpBridge.sortList, dpBridge.filterSortVersion], ..., { deep: true })` performs a deep traversal even though `dpBridge.filterSortVersion` already increments on every filter/sort mutation.
5. **Preset `package.json` files omit `"**/*.vue"` from `sideEffects` and tree-shaking test only inspects `package.json` text**:
   - Commit `ef56db4` added `"**/*.vue"` to `packages/katlux-toolkit/package.json`, but [`packages/katlux-preset-modern/package.json`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-preset-modern/package.json#L22-L26) and `packages/katlux-preset-dark/package.json` still omit `"**/*.vue"`.
   - Furthermore, [`tests/toolkit/treeshaking-sideeffects.test.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/tests/toolkit/treeshaking-sideeffects.test.ts#L1-L15) only asserts `expect(pkg.sideEffects).toContain('**/*.vue')` on the parsed JSON file rather than verifying actual bundler tree-shaking behavior.

## 2. Affected Files

- `packages/katlux-toolkit/src/runtime/composables/useVirtualScroll.ts`
- `packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts`
- `packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue`
- `packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue`
- `packages/katlux-toolkit/src/runtime/components/KDatatable/KDataIterator.global.vue`
- `packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue`
- `packages/katlux-toolkit/src/runtime/components/KGantt/KGantt.logic.ts`
- `packages/katlux-preset-modern/package.json`
- `packages/katlux-preset-dark/package.json`
- `tests/toolkit/treeshaking-sideeffects.test.ts`

## 3. Acceptance Criteria

- [x] Unwrap `unref(options.itemHeight)` before checking `typeof rawItemHeight === 'function'` in `useVirtualScroll.ts` and `useVirtualDataset.ts`, and widen `itemHeight` prop types on `KDatatable` and `KDataIterator` to `number | ((row: any, index: number) => number)`.
- [x] Add `gap?: number` prop (default `10`) to `KDataIterator.global.vue`, `KDataIterator.logic.ts`, and `KDataIterator.vue`, binding it to both `effectivePitchHeight` (`(props.itemHeight || 60) + (props.gap ?? 10)`) and CSS `--k-data-iterator-gap`.
- [x] In `KGantt.logic.ts`, round default `baseNow` to the start of the current UTC day (e.g. `Math.floor(Date.now() / 86_400_000) * 86_400_000`) or share it via Nuxt state so SSR and client hydration compute identical default `globalDateRange` boundaries.
- [x] In `useVirtualDataset.ts`, measure `containerRef.value?.querySelector('thead')?.offsetHeight` when available before falling back to `theadStickyOffset`, and remove `{ deep: true }` from the `filterSortVersion` watcher where version tracking already signals mutations.
- [x] Add `"**/*.vue"` to `sideEffects` in `packages/katlux-preset-modern/package.json` and `packages/katlux-preset-dark/package.json`, and add a bundler-level tree-shaking assertion in `tests/toolkit/treeshaking-sideeffects.test.ts`.

