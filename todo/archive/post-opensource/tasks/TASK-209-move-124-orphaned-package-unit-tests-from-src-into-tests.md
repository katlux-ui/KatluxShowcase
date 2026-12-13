# [TASK-209] Move 124 orphaned package unit tests from src/ into tests/

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `@katlux/block-charts`, `@katlux/block-ecommerce`, `@katlux/preset-modern`, `@katlux/preset-dark`
- **Type**: `Refactor`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:13:35.021Z
- **Updated**: 2026-12-02
- **Closed At**: 2026-12-02T09:07:20.863Z

---

## 1. Objective

Commit `9f96711` narrowed `vitest.config.ts` to `packages/*/tests/**/*.spec.ts`, silently excluding 124 unit tests across 4 packages that still keep specs under `src/runtime/**`: katlux-block-charts (15 files, 80 tests), katlux-block-ecommerce (3 files, 17 tests), katlux-preset-modern (2 files, 24 tests), and katlux-preset-dark (1 file, 3 tests). Per project rules, tests must live under `packages/<pkg>/tests/` rather than `src/`.

---

## 2. Scope & Requirements

- packages/katlux-block-charts (move src specs to tests/)
- packages/katlux-block-ecommerce (move src specs to tests/)
- packages/katlux-preset-modern (move src specs to tests/)
- packages/katlux-preset-dark (move src specs to tests/)

---

## 3. Notes

Replaces draft TASK-140 (which proposed reverting vitest.config.ts against .agents/rules/rules.md test layout rules).

---

## 4. Acceptance Criteria

- [x] Move all 21 spec files (124 tests) in katlux-block-charts, katlux-block-ecommerce, katlux-preset-modern, and katlux-preset-dark from src/ into each package's tests/ directory mirroring src/ 1:1
- [x] Keep vitest.config.ts strict on packages/*/tests/**/*.spec.ts (do not re-add packages/*/src/**/*.spec.ts)
- [x] Verify all 124 tests are discovered and pass via npm run ai:test
