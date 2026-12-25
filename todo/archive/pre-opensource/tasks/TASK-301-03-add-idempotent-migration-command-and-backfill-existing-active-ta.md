# [TASK-301-03] Add idempotent migration command and backfill existing active tasks

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: @katlux/mcp-workflow
- **Type**: `Feature`
- **Parent Task**: `TASK-301`
- **Assignee**: Unassigned
- **Created At**: 2026-12-24T13:47:14.095Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T21:26:52.713Z

---

## 1. Objective

Existing active tasks in todo/tasks/ were created before the parentId metadata field and ## Subtasks section existed and need to be backfilled to match the new schema.

---

## 2. Scope & Requirements

- Add an idempotent migration/doctor command in @katlux/mcp-workflow and run it on existing active tasks in todo/tasks/.

---

## 3. Notes

Added migrateActiveTasks/inferParentTaskId in packages/katlux-mcp-workflow/src/migrate.ts, exported from src/index.ts, exposed --migrate and --dry-run in bin/katlux-tasks.mjs, added unit tests in tests/migrate.spec.ts (2/2 passing), rebuilt @katlux/mcp-core and @katlux/mcp-workflow, and ran migration updating 30 of 82 active tasks (23 subtasks, 7 parent tasks).

---

## 4. Acceptance Criteria

- [x] Idempotent migration/doctor command detects subtasks by ID pattern (e.g. TASK-277-01 -> TASK-277) and populates Parent Task field on subtasks
- [x] Populates or updates ## Subtasks section with current statuses on all parent/umbrella tasks
- [x] Existing active tasks in todo/tasks/ are migrated cleanly without data loss
