# [TASK-250-02] Emit update:currentPage and update:modelValue on urlPageParam navigation in controlled KPagination

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: @katlux/toolkit
- **Type**: `Refactor`
- **Parent Task**: `TASK-250`
- **Related Tasks**: TASK-250-01
- **Assignee**: Unassigned
- **Created At**: 2026-12-18T14:38:06.635Z
- **Updated**: 2026-12-18
- **Closed At**: 2026-12-18T15:09:33.961Z

---

## 1. Objective

When KPagination runs in controlled mode (bound via :currentPage or :modelValue without :dataProvider), initial URL query resolution and urlPageParam route query navigation update localCurrentPage without emitting update:currentPage, update:modelValue, or change to the controlled parent. Controlled parents such as KDatatable and KDataIterator cannot stay synchronized with browser URL navigation until controlled KPagination emits these updates.

---

## 2. Scope & Requirements

- packages/katlux-toolkit/src/runtime/components/KPagination/KPagination.logic.ts — emit update:currentPage, update:modelValue, and change when urlPageParam initializes or updates currentPage in controlled mode (without :dataProvider), avoiding duplicate emissions when route query reflects an already-current page
- packages/katlux-toolkit/tests/components/KPagination/KPagination.logic.spec.ts — add unit tests for controlled urlPageParam initial hydration, browser back/forward query navigation, and standalone :dataProvider non-regression
- Check and sync apps/showcase/pages/components/pagination.vue, packages/katlux-mcp-helper/scripts/manifests/**, and .agents/skills/** if affected

---

## 3. Acceptance Criteria

- [x] KPagination in controlled mode (without :dataProvider) emits update:currentPage, update:modelValue, and change when urlPageParam initializes currentPage from URL query or updates via route query changes (browser back/forward)
- [x] Controlled KPagination does not emit duplicate update:currentPage events when updateUrlQuery updates the URL for an already-current page or prop change
- [x] Standalone KPagination with :dataProvider remains unchanged (mutates dp.setCurrentPage without breaking existing behavior)
- [x] Unit tests in KPagination.logic.spec.ts cover controlled urlPageParam initialization, query navigation, and standalone non-regression; npm run ai:check and npm run ai:test pass
