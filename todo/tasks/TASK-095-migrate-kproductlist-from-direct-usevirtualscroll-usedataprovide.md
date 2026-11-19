# [TASK-095] Migrate KProductList from direct useVirtualScroll + useDataProvider to useVirtualDataset

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/block-ecommerce (packages/katlux-block-ecommerce/src/runtime/components/KProductList/**)
- **Type**: `Refactor`
- **Related Tasks**: TASK-093
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

`KProductList` (`KProductList.vue` and `KProductList.logic.ts`) currently bypasses `useVirtualDataset` and manually wires `useDataProvider` + a bespoke `productItems` computed (`dp.rowMap`, `dp.allVisibleRows`, `dp.allData`, `dp.data`) + `useVirtualScroll` directly. This duplicates `resolveVirtualItemsArray`, lacks `totalCount` (`rowCount`) sizing, lacks `ensureVisiblePagesLoaded` / `processPageQueue` (breaking server random-access `resolveRangeRows`, `onDemand` batch `ensureRangeLoaded`, and encrypted row caching/decryption in virtual mode), misses `stateVersion` tracking on `productItems`, and leaves `onThresholdReach` calling `dp.nextPage()` even when `virtualScroll` is enabled.

---

## 2. Scope & Requirements

- 1. `packages/katlux-block-ecommerce/src/runtime/components/KProductList/KProductList.logic.ts`: Replace `useDataProvider(() => props.dataProvider)` with `useVirtualDataset` (or move the unified `useVirtualDataset` call into `useKProductListLogic` so props syncing, `update:currentPage`/`update:pageSize` emits, `pageRows`, `displayRows`, and virtual scroll bindings live in one place). Pass `columns: isGrid ? Number(props.gridColumns) || 4 : 1`, `itemHeight`, `viewportHeight`, `buffer`, `virtualScroll`, and `pageSize` reactively.
- 2. `packages/katlux-block-ecommerce/src/runtime/components/KProductList/KProductList.vue`: Remove the `useVirtualScroll` import (`L76`), the manual `productItems` computed (`L127-140`), and the direct `useVirtualScroll({...})` call (`L148-173`). Bind `.k-product-virtual-container` and `KProductListItem` / default slot to `displayRows` (or `displayProducts` backed by `displayRows`), `startIndex`, `containerRef`, `onScroll`, and `containerCssVars` from `useVirtualDataset`. Ensure `isEmpty` checks `datasetItems.value.length === 0` in virtual mode (instead of `productItems.value.length === 0`) and keep `v-if="loading && (!props.virtualScroll || displayProducts.length === 0)"` (or `initialLoad`) so mid-scroll page fetches don't unmount `.k-product-virtual-container`.
- 3. `packages/katlux-block-ecommerce/src/runtime/components/KProductList/KProductList.spec.ts`: Ensure all existing pagination/reactivity/emit tests pass and add virtual-scroll tests verifying grid `columns`, `displayRows` slicing, and on-demand/server range loading through `useVirtualDataset`.

---

## 3. Acceptance Criteria

- [x] Replace `useDataProvider(() => props.dataProvider)` in `KProductList.logic.ts` (or wire directly in `KProductList.vue`) with `useVirtualDataset` from `#toolkit/composables/useVirtualDataset`, passing `dataProvider: () => props.dataProvider`, `virtualScroll: () => !!props.virtualScroll`, `itemHeight: effectiveItemHeight`, `viewportHeight: () => props.viewportHeight || 600`, `columns: columnsCount`, `buffer: () => props.buffer ?? 2`, and `pageSize: () => props.pageSize`.
- [x] Remove the manual `productItems` computed (`KProductList.vue:127-140`) and the direct `useVirtualScroll` call (`KProductList.vue:148-173`), using `displayRows` (and `datasetItems`, `startIndex`, `containerRef`, `onScroll`, `containerCssVars`, `pageRows`, `loading`) returned by `useVirtualDataset`.
- [x] Ensure `KProductList` preserves non-virtual-scroll loading/empty states, `update:currentPage` / `update:pageSize` two-way binding, `KPagination` integration, and virtual scroll container reactivity (guarding loading skeleton in virtual mode so mid-scroll fetches do not unmount the scroll container).
- [x] Add/update unit tests in `packages/katlux-block-ecommerce/src/runtime/components/KProductList/KProductList.spec.ts` covering both paginated mode and virtual scroll mode (including `columns` grid calculation and server/on-demand range loading), and verify all tests in `KProductList.spec.ts` and `useVirtualDataset.spec.ts` pass.
