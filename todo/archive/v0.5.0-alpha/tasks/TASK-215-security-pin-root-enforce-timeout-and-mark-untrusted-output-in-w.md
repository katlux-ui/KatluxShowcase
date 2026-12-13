# [TASK-215] Security: Pin root, enforce timeout, and mark untrusted output in workflow_task runCheck

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `@katlux/mcp-workflow`
- **Type**: `Security`
- **Related Tasks**: TASK-176, TASK-180
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:13:35.626Z
- **Updated**: 2026-12-11
- **Closed At**: 2026-12-11T18:24:54.177Z

---

## 1. Objective

`katlux_workflow_task` with `runCheck: true` executes `npm run ai:check` in a shell without a timeout, allows `cwd` to select a subdirectory `package.json`, can be triggered repeatedly via unbounded `katlux_batch`, and returns raw error output without untrusted-content marking (`workflowTask.ts:98-114`).

---

## 2. Scope & Requirements

- packages/katlux-mcp-workflow/src/tools/workflowTask.ts (lines 98-114)

---

## 3. Notes

Reframed replacement for draft TASK-177. Keeps runCheck usable for workflow close gates (instead of breaking ergonomics by disabling by default), while fixing root pinning, timeouts, and untrusted output marking.

---

## 4. Notes

Elevated from `post-opensource` to `v0.5.0-opensource` (Wave 2 — MCP `SafeExec` Confinement) to prevent subdirectory `package.json` command hijacking and hung shell processes.

---

## 5. Acceptance Criteria

- [x] Pin runCheck and runTest execution strictly to the workspace root so cwd cannot target a subdirectory package.json
- [x] Enforce a strict shell execution timeout and cap batch execution
- [x] Mark error output returned to the assistant as untrusted content and add unit tests
- [x] Execute completion scripts via a confined SafeExec helper (execFileSync, pinned workspace root, strict timeout, batch rate cap) rather than unbounded shell execSync.
