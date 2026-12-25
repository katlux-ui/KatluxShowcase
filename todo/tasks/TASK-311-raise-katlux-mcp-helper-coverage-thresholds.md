# [TASK-311] Raise @katlux/mcp-helper coverage thresholds

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/mcp-helper` (`packages/katlux-mcp-helper/**`)
- **Type**: `Testing`
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T01:35:27.857Z

---

## 1. Objective

In vitest.config.ts, `@katlux/mcp-helper` has per-package thresholds locked at 78/65/88/78 (below the 80/75 global target). Add behavioral tests and raise its thresholds.

---

## 2. Scope & Requirements

- packages/katlux-mcp-helper/src/**
- packages/katlux-mcp-helper/tests/**
- vitest.config.ts

---

## 3. Acceptance Criteria

- [ ] Add behavioral tests covering uncovered branches in packages/katlux-mcp-helper/src/** (no line-only or trivial assertions)
- [ ] Raise packages/katlux-mcp-helper/src/** thresholds in vitest.config.ts above 78/65/88/78 toward the global 80/75 target
- [ ] Verify npm run test:coverage and npm run ai:check pass cleanly
