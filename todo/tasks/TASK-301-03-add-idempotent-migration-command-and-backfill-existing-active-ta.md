# [TASK-301-03] Add idempotent migration command and backfill existing active tasks

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: @katlux/mcp-workflow
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-24T13:47:14.095Z

---

## 1. Objective

Existing active tasks in todo/tasks/ were created before the parentId metadata field and ## Subtasks section existed and need to be backfilled to match the new schema.

---

## 2. Scope & Requirements

- Add an idempotent migration/doctor command in @katlux/mcp-workflow and run it on existing active tasks in todo/tasks/.

---

## 3. Acceptance Criteria

- [ ] Idempotent migration/doctor command detects subtasks by ID pattern (e.g. TASK-277-01 -> TASK-277) and populates Parent Task field on subtasks
- [ ] Populates or updates ## Subtasks section with current statuses on all parent/umbrella tasks
- [ ] Existing active tasks in todo/tasks/ are migrated cleanly without data loss
