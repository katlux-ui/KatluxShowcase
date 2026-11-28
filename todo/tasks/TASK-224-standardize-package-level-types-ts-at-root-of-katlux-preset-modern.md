# [TASK-224] Standardize package-level types.ts at root of @katlux/preset-modern

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-28T08:52:00.000Z
- **Updated**: 2026-11-28

---

## 1. Objective

Standardize package-level type placement by creating `packages/katlux-preset-modern/types.ts` (`<package-root>/types.ts`) and consolidating exported module/component types there.

---

## 2. Scope & Requirements

- Create `packages/katlux-preset-modern/types.ts` and move any exported package interfaces/types (e.g., `ModuleOptions` and shared preset prop contracts) into it.
- Update `packages/katlux-preset-modern/package.json` (`exports`, `files`), `tsconfig.json`, docs, MCP manifests, and `.agents/skills/katlux-presets/**`.

---

## 3. Acceptance Criteria

- [ ] `packages/katlux-preset-modern/types.ts` exists at package root and is wired cleanly.
- [ ] Docs, MCP manifests, and skills are updated if needed and `npm run ai:check` + `npm run ai:test` pass.

