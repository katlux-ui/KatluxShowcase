# [BUG-022] Virtual Scrolling Calls `setCurrentPage` Per Viewport Page Triggering URL Rewrites & Event Storm

- **Status**: `[ ] TODO`
- **Priority**: `P1 (Critical / Functional)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/presets`, `@katlux/providers` / `KDatatable.vue`, `ADataProvider.ts`
- **Related Files**: `packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue:423-450`, `packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue:178-197`, `packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue:423-445`, `packages/katlux-providers/services/DataProvider/ADataProvider.ts:400-420`, `packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.logic.ts:173-176`
- **Assignee**: Unassigned

---

## Description

In `KDatatable.vue` (and `KDataIterator.vue` across both default and modern presets), `processPageQueue` attempts to load missing pages in the virtual viewport by invoking `dp.setCurrentPage(p)` for each missing page slice.

Calling `ADataProvider.setCurrentPage()` during virtual scrolling causes several regressions:
1. **URL & History Pollution**: When `urlPageParam` is configured (e.g. `urlPageParam: 'page'`), `setCurrentPage` invokes `router.replace({ query })` on every scroll step, spamming browser history and rewriting the URL (`?page=2`, `?page=3`, etc.) while smoothly scrolling through a single continuous list.
2. **Page-Change Storm**: `KDatatable.logic.ts` detects changes to `currentPage` and emits `update:currentPage` and `page-change`. Any parent component binding `v-model:currentPage` experiences jitter, and any sibling `KPagination` component jumps erratically while the user is simply scrolling.
3. **Double Network Fetch**: `setCurrentPage()` triggers `loadPageData()`, causing concurrent redundant fetches alongside the virtual scroll threshold handler.

---

## Acceptance Criteria

1. **Side-Channel Window Fetching Without `setCurrentPage`**:
   - Virtual scroll page fetching must use a dedicated method (such as `loadPageSlice(pageNumber)` or `loadMore()`) that fetches and caches the required rows without mutating `dataProvider.currentPage`.
2. **URL Query Param Stability**:
   - Scrolling through a virtual list must NEVER invoke `router.replace()` or mutate `urlPageParam` in the URL query string.
3. **Event Isolation**:
   - `update:currentPage` and `page-change` must NOT fire during continuous virtual scrolling. They should only fire on explicit discrete pagination actions.
4. **Preset Parity**:
   - Apply the fix across `@katlux/toolkit` default preset (`KDatatable`, `KDataIterator`) and `@katlux/preset-modern` (`KDatatable`).
