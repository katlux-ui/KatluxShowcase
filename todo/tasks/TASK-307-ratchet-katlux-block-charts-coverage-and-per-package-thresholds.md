# [TASK-307] Ratchet @katlux/block-charts coverage and per-package thresholds

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/block-charts` (`packages/katlux-block-charts/**`)
- **Type**: `Testing`
- **Related Tasks**: TASK-297-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T01:35:20.268Z

---

## 1. Objective

In vitest.config.ts, `@katlux/block-charts` has per-package thresholds locked at a very low baseline (`statements: 20`, `branches: 28`, `functions: 18`, `lines: 20`), far below the global 80% / 75% targets. Add real behavioral tests and ratchet these thresholds up.

---

## 2. Scope & Requirements

- packages/katlux-block-charts/src/runtime/**
- packages/katlux-block-charts/tests/**
- vitest.config.ts

---

## 3. Acceptance Criteria

- [ ] Coordinate with or build after TASK-297-02 (chart provider.error integration tests) to avoid duplicate test work
- [ ] Add behavioral unit/integration tests covering uncovered runtime branches in packages/katlux-block-charts/src/runtime/** (no line-only or trivial assertions)
- [ ] Raise packages/katlux-block-charts/src/runtime/** thresholds in vitest.config.ts meaningfully above the 20/28/18/20 baseline toward the global 80/75 target
- [ ] Verify npm run test:coverage and npm run ai:check pass cleanly
