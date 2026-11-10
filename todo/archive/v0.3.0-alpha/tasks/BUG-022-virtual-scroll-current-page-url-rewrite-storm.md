# [BUG-022] Virtual Scrolling Calls `setCurrentPage` Per Viewport Page Triggering URL Rewrites & Event Storm

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (Critical / Functional)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/presets`, `@katlux/providers` / `KDatatable.vue`, `ADataProvider.ts`, `KPagination.vue`
- **Related Files**: `packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue`, `packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue`, `packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue`, `packages/katlux-providers/services/DataProvider/ADataProvider.ts`, `packages/katlux-toolkit/src/runtime/components/KPagination/KPagination.logic.ts`, `packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.logic.ts`
- **Assignee**: AI Agent

---

## Description

In `KDatatable.vue` (and `KDataIterator.vue` across both default and modern presets), `processPageQueue` attempts to load missing pages in the virtual viewport by invoking `dp.setCurrentPage(p)` for each missing page slice.

Calling `ADataProvider.setCurrentPage()` during virtual scrolling previously caused regressions:
1. **URL & History Pollution**: When `urlPageParam` was configured on providers, `setCurrentPage` invoked `router.replace({ query })` on scroll, spamming history and rewriting the URL.
2. **Page-Change Storm**: `KDatatable.logic.ts` detected changes to `currentPage` and emitted `update:currentPage` and `page-change`.
3. **Double Network Fetch**: Redundant concurrent fetches alongside virtual scrolling.

---

## Architectural Resolution & Fix

1. **Decoupled DataProviders from Routing**:
   - Removed `urlPageParam` from `IDataProviderOptions`, `ADataProvider`, and all subclass constructors/contextKey helpers.
   - Removed `getAppRoute`, `getAppRouter`, and `router.replace` calls from `ADataProvider.setCurrentPage`. Data providers are pure headless data engines with zero knowledge of browser routing or URLs.

2. **Moved `urlPageParam` to Presentation Layer (`KPagination`)**:
   - `KPagination` is the sole owner of URL query synchronization via its `urlPageParam` prop.
   - Forwarded `urlPageParam?: string` from wrapping data components (`KDatatable`, `KDataIterator`, `KProductList`) to `KPagination`.

3. **Guarded Virtual Scroll Event Storms & URL Mutations**:
   - In virtual scrolling mode, `KPagination` is not rendered (`v-if="!props.virtualScroll"`), guaranteeing that virtual scrolling NEVER invokes `router.replace` or mutates the URL.
   - In `KDatatable.logic.ts` and `KDataIterator.logic.ts`, guarded `watch(dpCurrentPage)` with `if (props.virtualScroll) return;` to suppress `update:currentPage`, `update:page`, and `page-change` events during virtual scrolling.

4. **Verification**:
   - Created `tests/toolkit/KPagination.url.test.ts` (5/5 tests passing).
   - Validated `tests/toolkit/KDatatable.virtual.test.ts` (10/10 tests passing).
   - Validated `packages/katlux-providers/services/DataProvider/` (17/17 test suites, 106 tests passing).
   - Validated `tests/toolkit/` (21/21 test suites, 119 tests passing).
