# [TASK-228] Standardize package-level types.ts at root of @katlux/mcp-workflow

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-28T08:52:00.000Z
- **Updated**: 2026-11-28

---

## 1. Objective

Standardize package-level type placement by moving `@katlux/mcp-workflow` types from `packages/katlux-mcp-workflow/src/types.ts` to `packages/katlux-mcp-workflow/types.ts` (`<package-root>/types.ts`).

---

## 2. Scope & Requirements

- Move interfaces/types from `packages/katlux-mcp-workflow/src/types.ts` to `packages/katlux-mcp-workflow/types.ts` (keeping runtime constants such as `CANONICAL_TASK_STATUSES` in `src/`).
- Update `packages/katlux-mcp-workflow/package.json`, `tsconfig.json`, `tsconfig.test.json`, `vitest.config.ts`, and internal imports.

---

## 3. Acceptance Criteria

- [ ] `packages/katlux-mcp-workflow/types.ts` exists at package root with all package interfaces/types.
- [ ] `npm run ai:check` + `npm run ai:test` pass cleanly.

