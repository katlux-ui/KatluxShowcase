# [TASK-227] Standardize package-level types.ts at root of @katlux/mcp-helper

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Assignee**: Unassigned
- **Created At**: 2026-11-28T08:52:00.000Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T02:08:56.393Z

---

## 1. Objective

Standardize package-level type placement by moving `@katlux/mcp-helper` types from `src/types.ts`, `src/types/*`, and `src/tools/scaffold/components/types.ts` to `packages/katlux-mcp-helper/types.ts` (`<package-root>/types.ts`).

---

## 2. Scope & Requirements

- Create `packages/katlux-mcp-helper/types.ts` and consolidate types from `src/types.ts`, `src/types/*`, and `src/tools/scaffold/components/types.ts`.
- Update `packages/katlux-mcp-helper/package.json`, `tsconfig.json`, `tsconfig.test.json`, `vitest.config.ts`, and internal imports.

---

## 3. Notes

Consolidated all types from `src/types.ts`, `src/types/index.ts`, `src/types/manifests.ts`, `src/types/tools.ts`, and `src/tools/scaffold/components/types.ts` into `packages/katlux-mcp-helper/types.ts` (matching `@katlux/mcp-core` conventions).

Updated:
- `packages/katlux-mcp-helper/package.json` (`files` and `./types` export)
- `packages/katlux-mcp-helper/build.config.ts` (`@katlux/mcp-helper/types` alias)
- `packages/katlux-mcp-helper/tsconfig.json` and `tsconfig.test.json` (`paths` + `include`)
- root `tsconfig.json` and `vitest.config.ts` (`@katlux/mcp-helper/types` alias)
- 29 internal files under `packages/katlux-mcp-helper/src/**` (including `export type * from '@katlux/mcp-helper/types'` in `src/index.ts` and `scaffold/components.ts`)
- Deleted old `src/types.ts`, `src/types/*`, and `src/tools/scaffold/components/types.ts`

Verification:
- `npm run build -w @katlux/mcp-helper`: passed (manifests + unbuild CJS/ESM/d.ts)
- `npm run ai:check`: passed across all 13 monorepo targets (0 errors)
- `npm run ai:test`: passed — 523 passed (523) | 3840 passed (3840)

Docs/manifests/skills sync: checked `apps/showcase/pages/mcp/helper.vue`, MCP manifests, and `.agents/skills/**` — no references to internal `src/types` paths required updating.

Note: `src/tools/scaffoldPresetComponent.ts` still contains `IContractProp`, `IContractEmit`, and `IPresetContract` inline; left in place to keep this change scoped strictly to the files listed in the task.

---

## 4. Acceptance Criteria

- [x] `packages/katlux-mcp-helper/types.ts` exists at package root with all package interfaces/types.
- [x] `npm run ai:check` + `npm run ai:test` pass cleanly.
