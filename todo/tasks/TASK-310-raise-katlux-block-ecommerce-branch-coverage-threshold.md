# [TASK-310] Raise @katlux/block-ecommerce branch coverage threshold

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/block-ecommerce` (`packages/katlux-block-ecommerce/**`)
- **Type**: `Testing`
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T01:35:27.626Z

---

## 1. Objective

In vitest.config.ts, `@katlux/block-ecommerce` has its branch coverage threshold locked at 62% (below the 75% global target). Add behavioral tests and raise its branch threshold.

---

## 2. Scope & Requirements

- packages/katlux-block-ecommerce/src/runtime/**
- packages/katlux-block-ecommerce/tests/**
- vitest.config.ts

---

## 3. Acceptance Criteria

- [ ] Add behavioral tests covering uncovered runtime branches in packages/katlux-block-ecommerce/src/runtime/** (no line-only or trivial assertions)
- [ ] Raise packages/katlux-block-ecommerce/src/runtime/** branch coverage threshold in vitest.config.ts above 62 toward the global 75% target
- [ ] Verify npm run test:coverage and npm run ai:check pass cleanly
