# [TASK-221] Standardize package-level types.ts at root of @katlux/providers

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Assignee**: Unassigned
- **Created At**: 2026-11-28T08:52:00.000Z
- **Updated**: 2026-12-23
- **Closed At**: 2026-12-23T22:26:53.442Z

---

## 1. Objective

Standardize package-level type placement by exposing and consolidating `@katlux/providers` types at `packages/katlux-providers/types.ts` (`<package-root>/types.ts`), matching the monorepo-wide package root `types.ts` convention.

---

## 2. Scope & Requirements

- Create/move package-level types entry to `packages/katlux-providers/types.ts` (consolidating `services/types.ts`, `services/types/*`, `services/EncryptionProvider/types*`, and `services/hydration/types.ts` as appropriate while preserving public `@katlux/providers` exports).
- Update `packages/katlux-providers/package.json` (`exports`, `files`), `tsconfig.json`, `vitest.config.ts`, showcase docs, MCP manifests (`types.manifest.json`), and `.agents/skills/katlux-providers/**`.

---

## 3. Acceptance Criteria

- [x] `packages/katlux-providers/types.ts` exists at package root and is exported/included cleanly.
- [x] All internal imports, docs, MCP manifests, and skills are updated and `npm run ai:check` + `npm run ai:test` pass.
