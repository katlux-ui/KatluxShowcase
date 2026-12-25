# [TASK-308] Raise @katlux/preset-dark branch coverage threshold

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/preset-dark` (`packages/katlux-preset-dark/**`)
- **Type**: `Testing`
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T01:35:27.230Z

---

## 1. Objective

In vitest.config.ts, `@katlux/preset-dark` has its branch coverage threshold locked at 50% (below the 75% global target). Add behavioral tests and raise its branch threshold.

---

## 2. Scope & Requirements

- packages/katlux-preset-dark/src/runtime/**
- packages/katlux-preset-dark/tests/**
- vitest.config.ts

---

## 3. Acceptance Criteria

- [ ] Add behavioral tests covering uncovered runtime branches in packages/katlux-preset-dark/src/runtime/** (no line-only or trivial assertions)
- [ ] Raise packages/katlux-preset-dark/src/runtime/** branch coverage threshold in vitest.config.ts above 50 toward the global 75% target
- [ ] Verify npm run test:coverage and npm run ai:check pass cleanly
