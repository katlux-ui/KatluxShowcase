# [TASK-227] Standardize package-level types.ts at root of @katlux/mcp-helper

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-28T08:52:00.000Z
- **Updated**: 2026-11-28

---

## 1. Objective

Standardize package-level type placement by moving `@katlux/mcp-helper` types from `src/types.ts`, `src/types/*`, and `src/tools/scaffold/components/types.ts` to `packages/katlux-mcp-helper/types.ts` (`<package-root>/types.ts`).

---

## 2. Scope & Requirements

- Create `packages/katlux-mcp-helper/types.ts` and consolidate types from `src/types.ts`, `src/types/*`, and `src/tools/scaffold/components/types.ts`.
- Update `packages/katlux-mcp-helper/package.json`, `tsconfig.json`, `tsconfig.test.json`, `vitest.config.ts`, and internal imports.

---

## 3. Acceptance Criteria

- [ ] `packages/katlux-mcp-helper/types.ts` exists at package root with all package interfaces/types.
- [ ] `npm run ai:check` + `npm run ai:test` pass cleanly.

