# [TASK-225] Standardize package-level types.ts at root of @katlux/preset-dark

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Assignee**: Unassigned
- **Created At**: 2026-11-28T08:52:00.000Z
- **Updated**: 2026-12-23
- **Closed At**: 2026-12-23T23:00:57.755Z

---

## 1. Objective

Standardize package-level type placement by creating `packages/katlux-preset-dark/types.ts` (`<package-root>/types.ts`) and consolidating exported module/preset types there.

---

## 2. Scope & Requirements

- Create `packages/katlux-preset-dark/types.ts` and move exported package interfaces/types (e.g., `ModuleOptions`) into it.
- Update `packages/katlux-preset-dark/package.json` (`exports`, `files`), `tsconfig.json`, docs, MCP manifests, and `.agents/skills/katlux-presets/**`.

---

## 3. Acceptance Criteria

- [x] `packages/katlux-preset-dark/types.ts` exists at package root and is wired cleanly.
- [x] Docs, MCP manifests, and skills are updated if needed and `npm run ai:check` + `npm run ai:test` pass.
