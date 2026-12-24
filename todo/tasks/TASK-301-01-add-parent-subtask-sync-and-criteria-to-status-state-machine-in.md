# [TASK-301-01] Add parent/subtask sync and criteria-to-status state machine in @katlux/mcp-workflow

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: @katlux/mcp-workflow
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-24T13:47:13.618Z

---

## 1. Objective

@katlux/mcp-workflow does not yet enforce a canonical parentId field on subtasks, maintain a synced ## Subtasks section on parent tasks, or enforce strict acceptance-criteria-to-status transitions with auto-close.

---

## 2. Scope & Requirements

- Update task parser/serializer in packages/katlux-mcp-workflow/src/parser.ts and state-machine/rollup logic in packages/katlux-mcp-workflow/src/tools/workflowTask.ts.
- Add unit tests covering the new schema and transitions.

---

## 3. Acceptance Criteria

- [ ] Task parser and serializer support a Parent Task (parentId) metadata field on subtasks and a ## Subtasks section with status on parent tasks
- [ ] Updating a subtask's status automatically updates its entry in the parent task's ## Subtasks section
- [ ] Strict criteria-to-status invariants enforced in workflowTask: some checked allows only IN PROGRESS or PAUSED; all checked auto-closes (when >= 1 criterion and no open subtasks); unchecking on a closed task reopens it
- [ ] Unit tests cover parser round-trip, subtask status rollup, and criteria-to-status transitions
