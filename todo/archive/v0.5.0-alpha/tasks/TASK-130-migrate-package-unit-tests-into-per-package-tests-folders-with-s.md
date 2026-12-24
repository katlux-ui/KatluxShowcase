# [TASK-130] Migrate package unit tests into per-package tests/ folders with standardized naming and build exclusion

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: Monorepo (`packages/*`, `vitest.config.ts`, `.agents/rules/rules.md`)
- **Type**: `Architecture`
- **Assignee**: Unassigned
- **Created At**: 2026-11-24T14:51:10.965Z
- **Updated**: 2026-11-24

---

## 1. Objective

Unit test files (`*.spec.ts`) are co-located inside package source directories (`packages/katlux-toolkit/src/runtime/**`, `packages/katlux-providers/services/**`, `packages/katlux-mcp-*/src/**`). This causes build friction (`nuxt-module-build` compiles `.spec.ts` into `dist/`, requiring a custom post-build `fs.unlinkSync` cleanup script in `@katlux/toolkit`), leaks `vitest/globals` into production `tsconfig.json` scopes, and clutters source folders with fragmented `*.branches.spec.ts` and `TASK-*` test files.

---

## 2. Scope & Requirements

- Move package unit tests into per-package `packages/<pkg>/tests/` folders mirroring the source directory hierarchy 1:1 (keeping root `tests/` for showcase/cross-package integration tests).
- Standardize file naming (`<SourceName>.spec.ts`, `<SourceName>.<aspect>.spec.ts`, `tests/integration/`), outer `describe('<SymbolName>')` blocks, and alias-based imports.
- Exclude `tests/**` from package builds and production `tsconfig.json` files while keeping test typechecking and Vitest discovery wired in `npm run ai:check` and `npm run ai:test`.
- Document the test directory and naming standards in `.agents/rules/rules.md`.

---

## 3. Notes

Split into per-package subtasks (`TASK-130-01` through `TASK-130-04`) to comply with the one-task-one-concern rule and avoid mass-editing hundreds of files in a single session.

---

## 4. Subtasks

- [x] **TASK-130-01**: Configure Vitest, tsconfig test isolation, and test naming rules in rules.md (`[x] CLOSED`)
- [x] **TASK-130-02**: Migrate and standardize @katlux/providers unit tests into packages/katlux-providers/tests/ (`[x] CLOSED`)
- [x] **TASK-130-03**: Migrate @katlux/toolkit tests into packages/katlux-toolkit/tests/ and remove build cleanup hack (`[x] CLOSED`)
- [x] **TASK-130-04**: Migrate @katlux/mcp-* unit tests into per-package tests/ folders and verify monorepo gates (`[x] CLOSED`)

---

## 5. Acceptance Criteria

- [ ] All workspace packages (`@katlux/providers`, `@katlux/toolkit`, `@katlux/mcp-*`) store unit specs exclusively under `packages/<pkg>/tests/` using 1:1 mirrored folder paths.
- [ ] Test files follow `<SourceName>.spec.ts` (or `<SourceName>.<aspect>.spec.ts` / `tests/integration/`) naming with outer `describe('<SymbolName>')` blocks; fragmented `*.branches.spec.ts` and `TASK-*` filenames are consolidated or renamed.
- [ ] Package builds (`nuxt-module-build`, `unbuild`) and production `tsconfig.json` files exclude `tests/**` natively without post-build `.spec.` file deletion hacks or `vitest/globals` leakage.
- [ ] Test folder structure and naming rules are documented in `.agents/rules/rules.md`.
- [ ] `npm run build`, `npm run ai:check`, and `npm run ai:test` pass with 80%+ coverage thresholds intact.
