# [TASK-224] Standardize package-level types.ts at root of @katlux/preset-modern

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Assignee**: Unassigned
- **Created At**: 2026-11-28T08:52:00.000Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T00:31:32.573Z

---

## 1. Objective

Standardize package-level type placement by creating `packages/katlux-preset-modern/types.ts` (`<package-root>/types.ts`) and consolidating exported module/component types there.

---

## 2. Scope & Requirements

- Create `packages/katlux-preset-modern/types.ts` and move any exported package interfaces/types (e.g., `ModuleOptions` and shared preset prop contracts) into it.
- Update `packages/katlux-preset-modern/package.json` (`exports`, `files`), `tsconfig.json`, docs, MCP manifests, and `.agents/skills/katlux-presets/**`.

---

## 3. Notes

Created packages/katlux-preset-modern/types.ts with ModuleOptions and all 11 component Props/Emits contracts, plus shared TButtonClassItem and TValidationState aliases. Wired package.json exports["./types"] and files, src/module.ts defineNuxtModule<ModuleOptions>, tsconfig.json, and vitest.config.ts. Updated all 11 preset-modern Vue components to import types from @katlux/preset-modern/types (removing unused IKDatatableAction import from KBulkActions.vue). Updated .agents/skills/katlux-presets/SKILL.md and apps/showcase/pages/developers/presets.vue. Verified with preset-modern build, npm run ai:check (13/13 targets, 0 errors), and npm run ai:test (523 files, 3838 tests passed).

---

## 4. Acceptance Criteria

- [x] `packages/katlux-preset-modern/types.ts` exists at package root and is wired cleanly.
- [x] Docs, MCP manifests, and skills are updated if needed and `npm run ai:check` + `npm run ai:test` pass.
