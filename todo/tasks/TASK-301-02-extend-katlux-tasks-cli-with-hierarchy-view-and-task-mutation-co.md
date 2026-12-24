# [TASK-301-02] Extend katlux-tasks CLI with hierarchy view and task mutation commands

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: @katlux/mcp-workflow
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-24T13:47:13.836Z

---

## 1. Objective

The katlux-tasks CLI currently only supports read/inspect operations and does not expose task mutation commands or render parent/subtask relationships.

---

## 2. Scope & Requirements

- Extend packages/katlux-mcp-workflow/bin/katlux-tasks.mjs to display hierarchy and expose archive, milestone move, criteria toggle, status update, and opt-in check/test flags delegating to handleWorkflowTask.

---

## 3. Acceptance Criteria

- [ ] katlux-tasks list and get views display parent/subtask hierarchy and subtask status
- [ ] CLI supports archiving completed tasks (--archive), moving tasks between milestones (--set-milestone), toggling acceptance criteria (--check-criterion / --uncheck-criterion / --check-all), and setting status (--set-status)
- [ ] Optional --run-check and --run-test flags remain opt-in (off by default) so @katlux/mcp-workflow stays repo-agnostic
- [ ] All mutation flags delegate directly to handleWorkflowTask so CLI and MCP enforce the same invariants
