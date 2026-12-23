# [TASK-222] Standardize package-level types.ts at root of @katlux/block-charts

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Assignee**: Unassigned
- **Created At**: 2026-11-28T08:52:00.000Z
- **Updated**: 2026-12-23
- **Closed At**: 2026-12-23T22:37:20.747Z

---

## 1. Objective

Standardize package-level type placement by moving exported interfaces and types from `packages/katlux-block-charts/src/runtime/**` into `packages/katlux-block-charts/types.ts` (`<package-root>/types.ts`).

---

## 2. Scope & Requirements

- Create `packages/katlux-block-charts/types.ts` and move exported interfaces/types from `src/runtime/composables/*.ts`, `src/runtime/utils/*.ts`, and `src/module.ts`.
- Update `packages/katlux-block-charts/package.json` (`exports`, `files`), `tsconfig.json`, `vitest.config.ts`, showcase docs, MCP manifests (`types.manifest.json`), and `.agents/skills/katlux-components/**`.

---

## 3. Acceptance Criteria

- [x] `packages/katlux-block-charts/types.ts` exists at package root with all package interfaces/types.
- [x] All internal imports, docs, MCP manifests, and skills are updated and `npm run ai:check` + `npm run ai:test` pass.
