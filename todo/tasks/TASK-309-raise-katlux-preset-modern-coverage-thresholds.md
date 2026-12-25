# [TASK-309] Raise @katlux/preset-modern coverage thresholds

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/preset-modern` (`packages/katlux-preset-modern/**`)
- **Type**: `Testing`
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T01:35:27.424Z

---

## 1. Objective

In vitest.config.ts, `@katlux/preset-modern` has per-package thresholds locked at 65/60/55/65 (below the 80/75 global target). Add behavioral tests and raise its thresholds.

---

## 2. Scope & Requirements

- packages/katlux-preset-modern/src/runtime/**
- packages/katlux-preset-modern/tests/**
- vitest.config.ts

---

## 3. Acceptance Criteria

- [ ] Add behavioral tests covering uncovered runtime branches in packages/katlux-preset-modern/src/runtime/** (no line-only or trivial assertions)
- [ ] Raise packages/katlux-preset-modern/src/runtime/** thresholds in vitest.config.ts above 65/60/55/65 toward the global 80/75 target
- [ ] Verify npm run test:coverage and npm run ai:check pass cleanly
