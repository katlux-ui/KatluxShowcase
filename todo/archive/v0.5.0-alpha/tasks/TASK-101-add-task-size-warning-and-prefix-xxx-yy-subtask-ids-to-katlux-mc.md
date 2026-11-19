# [TASK-101] Add task-size warning and PREFIX-XXX-YY subtask IDs to @katlux/mcp-workflow, and remove AGENTS.md gate

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Type**: `TASK`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Large single-concern tasks still cause quadratic token growth, while AGENTS.md rule #7 relies on prompt discipline alone and subtasks lack a structured PREFIX-XXX-YY-slug naming convention.

---

## 2. Scope & Requirements

packages/katlux-mcp-workflow (non-blocking size warning + PREFIX-XXX-YY subtask ID support) and AGENTS.md (remove manual task-splitting gate #7).

---

## 3. Acceptance Criteria

- [x] katlux_workflow_task (create/update) emits a non-blocking warning when a task exceeds size thresholds (e.g., file count or acceptance criteria count), even if single-concern
- [x] @katlux/mcp-workflow supports PREFIX-XXX-YY subtask IDs (e.g., TASK-XXX-YY-abc) across create, inspect, transition, and archive
- [x] Remove the manual task-splitting gate (#7) from AGENTS.md since it is handled by MCP
