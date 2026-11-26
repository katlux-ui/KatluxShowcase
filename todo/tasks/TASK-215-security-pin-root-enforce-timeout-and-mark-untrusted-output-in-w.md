# [TASK-215] Security: Pin root, enforce timeout, and mark untrusted output in workflow_task runCheck

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/mcp-workflow`
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:13:35.626Z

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

## 4. Acceptance Criteria

- [ ] Pin runCheck and runTest execution strictly to the workspace root so cwd cannot target a subdirectory package.json
- [ ] Enforce a strict shell execution timeout and cap batch execution
- [ ] Mark error output returned to the assistant as untrusted content and add unit tests
