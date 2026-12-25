# [TASK-226] Standardize package-level types.ts at root of @katlux/mcp-core

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Assignee**: Unassigned
- **Created At**: 2026-11-28T08:52:00.000Z
- **Updated**: 2026-12-23
- **Closed At**: 2026-12-23T23:41:47.787Z

---

## 1. Objective

Standardize package-level type placement by moving/exposing `@katlux/mcp-core` types at `packages/katlux-mcp-core/types.ts` (`<package-root>/types.ts`) instead of `src/types/*`.

---

## 2. Scope & Requirements

- Create `packages/katlux-mcp-core/types.ts` consolidating types from `src/types/*`, `src/introspection/types.ts`, `src/introspection/git/types.ts`, `src/plugin/types.ts`, etc.
- Update `packages/katlux-mcp-core/package.json`, `tsconfig.json`, `tsconfig.test.json`, `vitest.config.ts`, and internal imports.

---

## 3. Acceptance Criteria

- [x] `packages/katlux-mcp-core/types.ts` exists at package root with all package interfaces/types.
- [x] `npm run ai:check` + `npm run ai:test` pass cleanly.
