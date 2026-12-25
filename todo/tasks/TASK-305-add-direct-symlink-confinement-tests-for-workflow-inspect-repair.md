# [TASK-305] Add direct symlink confinement tests for workflow inspect, repair, and init

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Component / Package**: `@katlux/mcp-workflow` (`packages/katlux-mcp-workflow/tests/workspaceFsConfinement.spec.ts`)
- **Type**: `Testing`
- **Related Tasks**: TASK-180
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T00:56:23.414Z

---

## 1. Objective

`packages/katlux-mcp-workflow/tests/workspaceFsConfinement.spec.ts` tests `getTodoPaths`, `loadActiveTasks`, `syncTodoIndex`, and `handleWorkflowTask`, but does not directly test `handleWorkflowInspect` (including `action: 'doctor', repair: true`) or `handleWorkflowInit` when `todo/` is a symlink pointing outside the workspace.

---

## 2. Scope & Requirements

- Extend `packages/katlux-mcp-workflow/tests/workspaceFsConfinement.spec.ts` with direct symlink-escape tests for `handleWorkflowInspect` (`list`, `doctor` with `repair: true`) and `handleWorkflowInit`.

---

## 3. Notes

Follow-up from security audit of derived-path and symlink/junction confinement. Production code already enforces WorkspaceFS across all workflow tools.

---

## 4. Acceptance Criteria

- [ ] Add tests in `packages/katlux-mcp-workflow/tests/workspaceFsConfinement.spec.ts` verifying `handleWorkflowInspect({ action: 'list' })`, `handleWorkflowInspect({ action: 'doctor', repair: true })`, and `handleWorkflowInit` are blocked when `todo/` is a symlink pointing outside the workspace.
- [ ] Assert that external files remain untouched and unread under repair/init attempts.
