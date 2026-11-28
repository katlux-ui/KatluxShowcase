# [TASK-223] Standardize package-level types.ts at root of @katlux/block-ecommerce

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-28T08:52:00.000Z
- **Updated**: 2026-11-28

---

## 1. Objective

Standardize package-level type placement by consolidating `packages/katlux-block-ecommerce/src/runtime/types/product.ts` and component `.logic.ts` interfaces/types into `packages/katlux-block-ecommerce/types.ts` (`<package-root>/types.ts`).

---

## 2. Scope & Requirements

- Create `packages/katlux-block-ecommerce/types.ts` and move types from `src/runtime/types/product.ts`, `KProductList.logic.ts`, `KProductListItem.logic.ts`, and `src/module.ts`.
- Update `packages/katlux-block-ecommerce/package.json` (`exports`, `files`), `tsconfig.json`, `vitest.config.ts`, showcase docs, MCP manifests, and `.agents/skills/katlux-components/**`.

---

## 3. Acceptance Criteria

- [ ] `packages/katlux-block-ecommerce/types.ts` exists at package root with all package interfaces/types.
- [ ] All internal imports, docs, MCP manifests, and skills are updated and `npm run ai:check` + `npm run ai:test` pass.

