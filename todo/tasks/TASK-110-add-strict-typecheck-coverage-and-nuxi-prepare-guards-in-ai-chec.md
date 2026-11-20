# [TASK-110] Add Strict Typecheck Coverage and nuxi prepare Guards in ai-check.mjs and typecheck:all

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: tsconfig.json, package.json, scripts/ai-check.mjs
- **Type**: `DEBT`
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T16:20:43.050Z
- **Updated**: 2026-11-20
- **Closed At**: 2026-11-20T16:25:56.438Z

---

## 1. Objective

Root `tsconfig.json` still omits `"strict": true`, and neither `scripts/ai-check.mjs` nor `package.json` (`typecheck:all`) runs `vue-tsc -p packages/katlux-toolkit/tsconfig.json` (which extends `.nuxt/tsconfig.json` with strict mode). Additionally, `scripts/ai-check.mjs` runs `vue-tsc --noEmit -p apps/showcase/tsconfig.json` without ensuring `npx nuxi prepare apps/showcase` has generated fresh `.nuxt` types.

---

## 2. Scope & Requirements

Add strict typechecking coverage across root and `@katlux/toolkit` in `tsconfig.json`, `package.json` (`typecheck:all`), and `scripts/ai-check.mjs`, including automatic `nuxi prepare` guards when `.nuxt/tsconfig.json` is absent.

---

## 3. Acceptance Criteria

- [x] Enable `"strict": true` in root `tsconfig.json` (or add a dedicated `@katlux/toolkit` strict typecheck step `vue-tsc --noEmit -p packages/katlux-toolkit/tsconfig.json` after `nuxi prepare`).
- [x] Ensure `scripts/ai-check.mjs` and `npm run typecheck:all` automatically run `nuxi prepare` when `.nuxt/tsconfig.json` is missing in `packages/katlux-toolkit` or `apps/showcase`.
