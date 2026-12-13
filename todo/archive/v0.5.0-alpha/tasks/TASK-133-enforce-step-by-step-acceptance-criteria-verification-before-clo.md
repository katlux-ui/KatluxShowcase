# [TASK-133] Enforce step-by-step acceptance criteria verification before closing tasks

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Component / Package**: `.agents/rules/**`, `@katlux/mcp-core` (`packages/katlux-mcp-core/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-11-24T18:30:32.483Z
- **Updated**: 2026-11-24
- **Closed At**: 2026-11-24T18:41:55.013Z

---

## 1. Objective

When AI agents work on a task, they do not consistently verify and check off each acceptance criterion one by one as they complete the work, instead leaving criteria unchecked or attempting to close the task in bulk.

---

## 2. Scope & Requirements

- Update agent rules (.agents/rules/rules.md / AGENTS.md) to require checking off acceptance criteria one by one via katlux_workflow_task (criteriaUpdates) as each item is completed.
- Verify/enforce in katlux_workflow_task close-gate that transitioning to [x] CLOSED fails if any acceptance criterion is unchecked.

---

## 3. Acceptance Criteria

- [x] Agent rules explicitly instruct AI to verify and check off each acceptance criterion one by one using katlux_workflow_task (criteriaUpdates) as work progresses.
- [x] katlux_workflow_task blocks transitioning a task to [x] CLOSED if any acceptance criterion remains unchecked.
- [x] Only after all acceptance criteria are checked (and required checks pass) can the task be closed.
