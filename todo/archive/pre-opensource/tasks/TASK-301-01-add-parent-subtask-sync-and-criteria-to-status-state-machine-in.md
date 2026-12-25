# [TASK-301-01] Add parent/subtask sync and criteria-to-status state machine in @katlux/mcp-workflow

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: @katlux/mcp-workflow
- **Type**: `Feature`
- **Parent Task**: `TASK-301`
- **Assignee**: Unassigned
- **Created At**: 2026-12-24T13:47:13.618Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T13:55:13.320Z

---

## 1. Objective

@katlux/mcp-workflow does not yet enforce a canonical parentId field on subtasks, maintain a synced ## Subtasks section on parent tasks, or enforce strict acceptance-criteria-to-status transitions with auto-close.

---

## 2. Scope & Requirements

- Update task parser/serializer in packages/katlux-mcp-workflow/src/parser.ts and state-machine/rollup logic in packages/katlux-mcp-workflow/src/tools/workflowTask.ts.
- Add unit tests covering the new schema and transitions.

---

## 3. Notes

Implemented parentId metadata field and ## Subtasks section round-tripping in parser.ts/types.ts, automatic subtask-to-parent status sync in workflowTask.ts (replacing maybeAutoCompleteParentTask with syncSubtaskToParent + findOpenSubtasks), and strict criteria-to-status state machine (applyCriteriaStatusStateMachine) enforcing IN PROGRESS/PAUSED on partial checks, auto-close on all-checked with >=1 criterion and no open subtasks, and reopen on uncheck of closed tasks. Verified with npm run ai:test -- packages/katlux-mcp-workflow/tests/parentSubtaskAndStateMachine.spec.ts (3/3 passed) and prior mcp-workflow suite (40/40 passed).

---

## 4. Acceptance Criteria

- [x] Task parser and serializer support a Parent Task (parentId) metadata field on subtasks and a ## Subtasks section with status on parent tasks
- [x] Updating a subtask's status automatically updates its entry in the parent task's ## Subtasks section
- [x] Strict criteria-to-status invariants enforced in workflowTask: some checked allows only IN PROGRESS or PAUSED; all checked auto-closes (when >= 1 criterion and no open subtasks); unchecking on a closed task reopens it
- [x] Unit tests cover parser round-trip, subtask status rollup, and criteria-to-status transitions
