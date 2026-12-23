# [TASK-223] Standardize package-level types.ts at root of @katlux/block-ecommerce

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Assignee**: Unassigned
- **Created At**: 2026-11-28T08:52:00.000Z
- **Updated**: 2026-12-23
- **Closed At**: 2026-12-23T22:51:33.273Z

---

## 1. Objective

Standardize package-level type placement by consolidating `packages/katlux-block-ecommerce/src/runtime/types/product.ts` and component `.logic.ts` interfaces/types into `packages/katlux-block-ecommerce/types.ts` (`<package-root>/types.ts`).

---

## 2. Scope & Requirements

- Create `packages/katlux-block-ecommerce/types.ts` and move types from `src/runtime/types/product.ts`, `KProductList.logic.ts`, `KProductListItem.logic.ts`, and `src/module.ts`.
- Update `packages/katlux-block-ecommerce/package.json` (`exports`, `files`), `tsconfig.json`, `vitest.config.ts`, showcase docs, MCP manifests, and `.agents/skills/katlux-components/**`.

---

## 3. Notes

Verified all scope items were already implemented in the repository (prior commit 490b9475 "ecommerce block type fix"). Confirmed zero remaining references to src/runtime/types/product or #block-ecommerce/types, and verified both npm run ai:check (0 errors across all 13 monorepo targets) and npm run ai:test (523 files / 3837 tests passed).

---

## 4. Acceptance Criteria

- [x] `packages/katlux-block-ecommerce/types.ts` exists at package root with all package interfaces/types.
- [x] All internal imports, docs, MCP manifests, and skills are updated and `npm run ai:check` + `npm run ai:test` pass.
