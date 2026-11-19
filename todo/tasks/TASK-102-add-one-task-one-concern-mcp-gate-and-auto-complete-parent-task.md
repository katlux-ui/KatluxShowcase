# [TASK-102] Add one-task-one-concern MCP gate and auto-complete parent task on subtask completion

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Type**: `TASK`
- **Assignee**: Unassigned

---

## 1. Objective

Multi-concern tasks still slip through without an MCP-level gate, and parent tasks with exploded subtasks require manual completion after all subtasks finish.

---

## 2. Scope & Requirements

packages/katlux-mcp-workflow (one-task-one-concern hard gate + automatic parent task completion when all subtasks complete).

---

## 3. Acceptance Criteria

- [ ] katlux_workflow_task (create/update) enforces a hard gate against multi-concern tasks, requiring them to be exploded into separate main tasks or PREFIX-XXX-YY subtasks
- [ ] When all PREFIX-XXX-YY subtasks of a parent task are marked completed, @katlux/mcp-workflow automatically marks the parent PREFIX-XXX task as completed
