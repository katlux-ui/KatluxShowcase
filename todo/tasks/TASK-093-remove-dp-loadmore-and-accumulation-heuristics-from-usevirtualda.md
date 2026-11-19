# [TASK-093] Remove dp.loadMore() and accumulation heuristics from useVirtualDataset, cacheStateHelpers, and KProductList

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/toolkit, @katlux/block-ecommerce
- **Type**: `Refactor`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

`useVirtualDataset.ts` and `KProductList.vue` still call `dp.loadMore()` and `cacheStateHelpers.ts` still maintains `isProviderAccumulating` / `'accumulate'` classification to support legacy `pageData` accumulation. Once `BUG-105` turns `loadMore()` into an alias for `nextPage()`, these calls and heuristics are obsolete and should be removed.

---

## 2. Scope & Requirements

Remove `dp.loadMore()` calls from `useVirtualDataset.ts` (`onThresholdReach` and `ensureVisiblePagesLoaded`) and `KProductList.vue`, and remove `isProviderAccumulating` / `'accumulate'` classification from `packages/katlux-toolkit/src/runtime/composables/virtualDataset/cacheStateHelpers.ts`. Verify server random-access virtual scrolling with unit tests.

---

## 3. Acceptance Criteria

- [x] Remove dp.loadMore() calls from useVirtualDataset.ts (onThresholdReach and ensureVisiblePagesLoaded) and KProductList.vue.
- [x] Remove isProviderAccumulating and 'accumulate' classification from packages/katlux-toolkit/src/runtime/composables/virtualDataset/cacheStateHelpers.ts.
- [x] Verify server random-access virtual scrolling with unit tests.
