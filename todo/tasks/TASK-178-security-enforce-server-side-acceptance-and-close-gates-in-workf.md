# [TASK-178] Security: Enforce server-side acceptance and close gates in workflowTask

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `@katlux/mcp-workflow` (`packages/katlux-mcp-workflow/src/tools/workflowTask.ts`)
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:56:01.543Z
- **Updated**: 2026-11-28

---

## 1. Objective

Acceptance and close gates in `katlux_workflow_task` are self-declared: a single `create` call can create a task with all criteria checked and status `[x] CLOSED` and immediately update `todo/INDEX.md`. Gates are disabled by default, and `force` allows archiving unclosed tasks. (A previous "step-by-step force" commit only modified the rules file.)

Reference: `workflowTask.ts:116-127, 201-263, 323-357`

---

## 2. Scope & Requirements

- katlux-mcp-workflow/src/tools/workflowTask.ts (lines 116-127, 152-176, 201-263, 323-357)
- scripts/archive-closed-tasks.mjs

---

## 3. Notes

Merged TASK-185 (parent task auto-close & archive script close gates) into this task.

---

## 4. Notes

Elevated from `post-opensource` to `v0.5.0-opensource` (Wave 2 — MCP Workflow Integrity) so server-side close and acceptance criteria gates are enforced by default before public release.

---

## 5. Acceptance Criteria

- [x] `create` cannot produce a task with status `[x] CLOSED` or pre-checked acceptance criteria bypassing verification.
- [x] Close gates are enforced server-side by default rather than being self-declared or opt-in.
- [x] `force` cannot be used to bypass close-gate requirements when archiving unclosed tasks (or is appropriately restricted).
- [x] Tests verify lifecycle transitions and close-gate enforcement.
- [x] Parent task auto-close in workflowTask.ts checks parent acceptance criteria before setting status to closed (merged from TASK-185)
- [x] scripts/archive-closed-tasks.mjs rejects or flags tasks with unchecked acceptance criteria boxes (merged from TASK-185)
