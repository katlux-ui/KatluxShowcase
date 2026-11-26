# [TASK-180] Security: Enforce path confinement on all derived paths and symlink targets

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `@katlux/mcp-core` & `@katlux/mcp-workflow` (`utils/pathConfinement.ts`, `indexManager.ts`)
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:56:03.126Z
- **Updated**: 2026-11-26

---

## 1. Objective

Path confinement checks `cwd`, but not paths derived from it. Via a junction/symlink folder pointing outside the workspace, `katlux_workflow_task` wrote `todo/INDEX.md` and a task file outside the root. When `todo` was linked outside, `katlux_workflow_inspect` read the external file and repair mode rewrote it.

Reference: `utils/pathConfinement.ts:214-223, 425-445`, `katlux-mcp-workflow/src/indexManager.ts:11-19`

---

## 2. Scope & Requirements

- Enforce path confinement on all derived paths after symlink/junction resolution in `pathConfinement.ts`.
- Ensure `indexManager.ts` and `workflow_task` validate resolved target paths before reading or writing.
- Add tests for symlink/junction confinement bypasses.

---

## 3. Acceptance Criteria

- [ ] All derived paths (e.g., `todo/`, `todo/INDEX.md`, task files) are resolved (including symlinks/junctions) and checked against workspace confinement.
- [ ] A symlink or junction pointing outside the workspace root cannot cause `workflow_task` or `workflow_inspect` (including repair mode) to read or write outside the root.
- [ ] Tests cover symlink/junction escape attempts for both `workflow_task` and `indexManager`.
