# [TASK-097] KProductList Missing page-change Emit

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/block-ecommerce (`packages/katlux-block-ecommerce/**`)
- **Type**: `bug`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

`KProductList` (`packages/katlux-block-ecommerce/src/runtime/components/KProductList/KProductList.vue:81-84`, `KProductList.logic.ts:22-25, 114-121`) only defines and emits `update:currentPage` and `update:pageSize`; `page-change` was removed, breaking backward compatibility for listeners on `@page-change`.

---

## 2. Scope & Requirements

- Re-add `(e: 'page-change', page: number): void` to `KProductList.vue` and `KProductList.logic.ts`.

---

## 3. Acceptance Criteria

- [x] Restore `(e: 'page-change', page: number): void` alongside `update:currentPage` in `KProductList.vue` (`packages/katlux-block-ecommerce/src/runtime/components/KProductList/KProductList.vue:81-84`) and `KProductList.logic.ts` (`KProductList.logic.ts:22-25, 114-121`).
- [x] Add unit tests verifying `KProductList` emits both `update:currentPage` and `page-change`.
