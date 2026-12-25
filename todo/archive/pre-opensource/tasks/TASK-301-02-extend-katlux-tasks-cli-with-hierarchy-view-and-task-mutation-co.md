# [TASK-301-02] Extend katlux-tasks CLI with hierarchy view and task mutation commands

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: @katlux/mcp-workflow
- **Type**: `Feature`
- **Parent Task**: `TASK-301`
- **Assignee**: Unassigned
- **Created At**: 2026-12-24T13:47:13.836Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T15:28:55.636Z

---

## 1. Objective

The katlux-tasks CLI currently only supports read/inspect operations and does not expose task mutation commands or render parent/subtask relationships.

---

## 2. Scope & Requirements

- Extend packages/katlux-mcp-workflow/bin/katlux-tasks.mjs to display hierarchy and expose archive, milestone move, criteria toggle, status update, and opt-in check/test flags delegating to handleWorkflowTask.

---

## 3. Notes

Extended packages/katlux-mcp-workflow/bin/katlux-tasks.mjs with parent/subtask hierarchy rendering in list/detail views (and JSON output) and mutation flags (--set-status, --set-milestone, --notes, --check-criterion, --uncheck-criterion, --check-all, --archive, opt-in --run-check/--run-test) delegating directly to handleWorkflowTask. Verified via npx vitest run packages/katlux-mcp-workflow/tests/tasksCli.spec.ts (6/6 passed).

---

## 4. Acceptance Criteria

- [x] katlux-tasks list and get views display parent/subtask hierarchy and subtask status
- [x] CLI supports archiving completed tasks (--archive), moving tasks between milestones (--set-milestone), toggling acceptance criteria (--check-criterion / --uncheck-criterion / --check-all), and setting status (--set-status)
- [x] Optional --run-check and --run-test flags remain opt-in (off by default) so @katlux/mcp-workflow stays repo-agnostic
- [x] All mutation flags delegate directly to handleWorkflowTask so CLI and MCP enforce the same invariants
