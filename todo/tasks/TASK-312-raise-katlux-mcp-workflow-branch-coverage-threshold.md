# [TASK-312] Raise @katlux/mcp-workflow branch coverage threshold

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/mcp-workflow` (`packages/katlux-mcp-workflow/**`)
- **Type**: `Testing`
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T01:35:28.097Z

---

## 1. Objective

In vitest.config.ts, `@katlux/mcp-workflow` has its branch coverage threshold locked at 70% (below the 75% global target). Add behavioral tests and raise its branch threshold.

---

## 2. Scope & Requirements

- packages/katlux-mcp-workflow/src/**
- packages/katlux-mcp-workflow/tests/**
- vitest.config.ts

---

## 3. Acceptance Criteria

- [ ] Add behavioral tests covering uncovered branches in packages/katlux-mcp-workflow/src/** (no line-only or trivial assertions)
- [ ] Raise packages/katlux-mcp-workflow/src/** branch coverage threshold in vitest.config.ts above 70 toward the global 75% target
- [ ] Verify npm run test:coverage and npm run ai:check pass cleanly
