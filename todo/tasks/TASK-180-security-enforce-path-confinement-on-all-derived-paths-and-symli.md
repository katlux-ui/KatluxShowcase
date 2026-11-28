# [TASK-180] Security: Enforce path confinement on all derived paths and symlink targets

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `@katlux/mcp-core` & `@katlux/mcp-workflow` (`utils/pathConfinement.ts`, `indexManager.ts`)
- **Type**: `Security`
- **Related Tasks**: TASK-179, TASK-182-01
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

## 3. Notes

Wave 2 (MCP `WorkspaceFS` Confinement) — Structural fix preventing repeat regressions across UNC paths (`TASK-179`), symlink/junction derived paths (`TASK-180`), and NTFS ADS / `$HOME` roots (`TASK-182-01`).

---

## 4. Acceptance Criteria

- [x] All derived paths (e.g., `todo/`, `todo/INDEX.md`, task files) are resolved (including symlinks/junctions) and checked against workspace confinement.
- [x] A symlink or junction pointing outside the workspace root cannot cause `workflow_task` or `workflow_inspect` (including repair mode) to read or write outside the root.
- [x] Tests cover symlink/junction escape attempts for both `workflow_task` and `indexManager`.
- [x] Centralize MCP filesystem reads, writes, and realpath checks behind a single confined WorkspaceFS gateway and enforce an ESLint no-restricted-imports rule banning direct node:fs usage in MCP scanner/tool feature modules.
