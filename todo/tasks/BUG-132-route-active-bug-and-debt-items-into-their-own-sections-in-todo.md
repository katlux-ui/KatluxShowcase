# [BUG-132] Route active BUG and DEBT items into their own sections in todo/INDEX.md

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Parent Task**: `TASK-250` (This task is a subtask of TASK-250.)
- **Component / Package**: `@katlux/mcp-workflow` (`packages/katlux-mcp-workflow/src/indexManager.ts`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T15:00:34.608Z
- **Updated**: 2026-12-13

---

## 1. Objective

`syncTodoIndex()` in `packages/katlux-mcp-workflow/src/indexManager.ts` (lines 231-295) only rewrites the first 6-column table (`## 1. Feature Backlog`) in `todo/INDEX.md` with all active tasks regardless of prefix (`TASK`, `BUG`, `DEBT`, `RFC`), and never updates `## 2. Active Bugs & Defects` or `## 3. Active Technical Debt`. Consequently, `todo/INDEX.md` currently lists active `BUG-123`..`BUG-131` inside Feature Backlog while `## 2. Active Bugs & Defects` prints `*(None)*`, and any open `DEBT-*` item is similarly omitted from `## 3. Active Technical Debt` (which continues to print `*(None)*`).

---

## 2. Scope & Requirements

- Update `syncTodoIndex()` in `packages/katlux-mcp-workflow/src/indexManager.ts` to populate `## 1. Feature Backlog`, `## 2. Active Bugs & Defects`, and `## 3. Active Technical Debt` separately based on task ID prefix (`TASK`/`RFC`, `BUG`, `DEBT`).
- Add positive and negative unit tests in `packages/katlux-mcp-workflow/tests/` verifying section routing, metadata preservation, and `*(None)*` placeholder handling.
- Re-sync `todo/INDEX.md` so active bugs and debt are accurately listed in their sections.

---

## 3. Acceptance Criteria

- [ ] Update syncTodoIndex() in packages/katlux-mcp-workflow/src/indexManager.ts to partition active items by prefix into Section 1 (Feature Backlog: TASK/RFC), Section 2 (Active Bugs & Defects: BUG), and Section 3 (Active Technical Debt: DEBT), rendering `*(None)*` only when a section is genuinely empty
- [ ] Add unit tests in packages/katlux-mcp-workflow/tests/ covering multi-section todo/INDEX.md sync with mixed active TASK, BUG, and DEBT items as well as empty-section fallbacks
- [ ] Regenerate todo/INDEX.md via katlux_workflow_inspect doctor/sync so active BUG-* items appear under Active Bugs & Defects instead of Feature Backlog
- [ ] Run `npm run ai:check` and `npm run ai:test` with zero errors
