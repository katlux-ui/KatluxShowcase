# [TASK-130-01] Configure Vitest, tsconfig test isolation, and test naming rules in rules.md

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: Monorepo Config (`vitest.config.ts`, `package.json`, `packages/*/tsconfig*.json`, `.agents/rules/rules.md`)
- **Type**: `Architecture`
- **Parent Task**: `TASK-130`
- **Assignee**: Unassigned
- **Created At**: 2026-11-24T14:52:37.682Z
- **Updated**: 2026-11-24
- **Closed At**: 2026-11-24T16:49:15.175Z

---

## 1. Objective

Before moving package `.spec.ts` files out of `src/` and `services/`, Vitest discovery, production vs. test TypeScript configs, and agent/developer rules need to support `packages/*/tests/` cleanly.

---

## 2. Scope & Requirements

- Update `vitest.config.ts` `include` / `coverage` globs for `packages/*/tests/**/*.spec.ts`.
- Configure production `tsconfig.json` vs. `tsconfig.test.json` across workspace packages and wire test typechecking into `typecheck:all` / `ai:check`.
- Document test directory mirroring and file/suite naming standards in `.agents/rules/rules.md`.

---

## 3. Acceptance Criteria

- [x] `vitest.config.ts` discovers `packages/*/tests/**/*.spec.ts` alongside root `tests/**/*.test.ts` and preserves 80%+ coverage thresholds on runtime/service sources.
- [x] Per-package `tsconfig.json` excludes `tests/**` (and removes `vitest/globals` from production scope), while dedicated `tsconfig.test.json` configs are wired into `typecheck:*` / `npm run ai:check`.
- [x] `.agents/rules/rules.md` documents the per-package `tests/` layout, 1:1 path mirroring, `<SourceName>.spec.ts` / `<SourceName>.<aspect>.spec.ts` / `tests/integration/` naming rules, and outer `describe('<SymbolName>')` standard.
