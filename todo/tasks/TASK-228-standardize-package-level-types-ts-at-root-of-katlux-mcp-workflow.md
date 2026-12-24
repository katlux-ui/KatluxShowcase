# [TASK-228] Standardize package-level types.ts at root of @katlux/mcp-workflow

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Assignee**: Unassigned
- **Created At**: 2026-11-28T08:52:00.000Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T02:17:20.371Z

---

## 1. Objective

Standardize package-level type placement by moving `@katlux/mcp-workflow` types from `packages/katlux-mcp-workflow/src/types.ts` to `packages/katlux-mcp-workflow/types.ts` (`<package-root>/types.ts`).

---

## 2. Scope & Requirements

- Move interfaces/types from `packages/katlux-mcp-workflow/src/types.ts` to `packages/katlux-mcp-workflow/types.ts` (keeping runtime constants such as `CANONICAL_TASK_STATUSES` in `src/`).
- Update `packages/katlux-mcp-workflow/package.json`, `tsconfig.json`, `tsconfig.test.json`, `vitest.config.ts`, and internal imports.

---

## 3. Notes

Moved all @katlux/mcp-workflow interfaces/types (including IMilestoneSummary) to packages/katlux-mcp-workflow/types.ts with self-contained string literal unions, extracted runtime constants (CANONICAL_TASK_STATUSES, TASK_PRIORITIES, TASK_PREFIXES) to packages/katlux-mcp-workflow/src/constants.ts typed with satisfies against @katlux/mcp-workflow/types, removed packages/katlux-mcp-workflow/src/types.ts, and wired ./types exports, files, unbuild alias, tsconfig.json, tsconfig.test.json, root tsconfig.json, vitest.config.ts, and internal imports. Verification: npm --workspace=@katlux/mcp-workflow run build succeeded (251 kB), npm run ai:test -- packages/katlux-mcp-workflow/tests/ passed (6/6 files, 40/40 tests), npm run ai:check passed across all 13 monorepo targets (0 errors), and full npm run ai:test passed (523/523 files, 3840/3840 tests). No showcase docs, MCP manifests, or skills required changes because public tool APIs and behavior are unchanged.

---

## 4. Acceptance Criteria

- [x] `packages/katlux-mcp-workflow/types.ts` exists at package root with all package interfaces/types.
- [x] `npm run ai:check` + `npm run ai:test` pass cleanly.
