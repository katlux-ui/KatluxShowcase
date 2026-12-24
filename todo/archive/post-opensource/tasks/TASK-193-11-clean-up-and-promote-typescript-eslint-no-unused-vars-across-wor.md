# [TASK-193-11] Clean up and promote @typescript-eslint/no-unused-vars across workspace

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: eslint
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-09T20:52:04.429Z
- **Updated**: 2026-12-10
- **Closed At**: 2026-12-10T00:27:42.728Z

---

## 1. Objective

@typescript-eslint/no-unused-vars currently emits 1,115 warnings across 335 files (in addition to JS-only no-unused-vars violations once core no-unused-vars is properly scoped away from TS/Vue). Because this spans 335 files across all packages, showcase, and tests, it must be cleaned up separately from smaller rule promotions. Note: can be executed in per-package commits if needed.

---

## 2. Scope & Requirements

eslint.config.mjs and 335+ files across packages/*, apps/showcase, tests/, and scripts/

---

## 3. Notes

Added Pug template tokenization (`scripts/eslint-pug-tokenizer.mjs`) in `eslint.config.mjs` so `<template lang="pug">` references are tracked accurately instead of emitting ~782 false-positive unused-variable warnings. Cleaned up all remaining real `@typescript-eslint/no-unused-vars`, `no-unused-vars`, and Pug-surfaced Vue template lint errors across packages/*, apps/showcase, tests/, and scripts/, exempted `**/tests/fixtures/**` from `@typescript-eslint/no-unused-vars` to preserve consumer-app benchmark fixtures, and promoted both `@typescript-eslint/no-unused-vars` and `no-unused-vars` to `error`. Verified `npm run ai:check` (13/13 targets, 0 errors) and `npm run ai:test` (486 test files, 3510 tests passed).

---

## 4. Acceptance Criteria

- [x] Audit and clean up @typescript-eslint/no-unused-vars warnings in packages/* runtime source files (or prefix intentional unused parameters with _)
- [x] Audit and clean up @typescript-eslint/no-unused-vars warnings in apps/showcase and tests/ (and JS no-unused-vars in .js/.mjs scripts)
- [x] Promote @typescript-eslint/no-unused-vars (and JS-scoped no-unused-vars) to error in eslint.config.mjs
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
