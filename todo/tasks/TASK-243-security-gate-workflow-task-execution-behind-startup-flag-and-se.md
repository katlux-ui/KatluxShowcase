# [TASK-243] Security: Gate workflow_task execution behind startup flag and set destructiveHint true

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Parent Task**: `TASK-250` (This task is a subtask of TASK-250.)
- **Component / Package**: `@katlux/mcp-workflow` (`packages/katlux-mcp-workflow/src/tools/workflowTask.ts`)
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:52:40.870Z
- **Updated**: 2026-12-13

---

## 1. Objective

In `katlux_workflow_task`, workspace `ai:check` and `ai:test` execution is not gated behind a server startup opt-in flag and runs automatically by default on task close whenever those root package commands exist. In addition, `katlux_workflow_task` (`toolDefinitions.ts:132`) and `katlux_batch` (`packages/katlux-mcp-core/src/index.ts:186`) still declare `destructiveHint: false` despite executing workspace commands and unlinking archived task files, and the obsolete `force` archive-bypass parameter remains in the tool schema even though the handler ignores it.

---

## 2. Scope & Requirements

- Gate `runCheck` and `runTest` execution in `packages/katlux-mcp-workflow/src/tools/workflowTask.ts` behind an explicit server startup opt-in flag / env variable (default off).
- Set `destructiveHint: true` on `katlux_workflow_task` (`packages/katlux-mcp-workflow/src/toolDefinitions.ts`) and `katlux_batch` (`packages/katlux-mcp-core/src/index.ts`).
- Remove the unused `force` parameter from `WorkflowTaskSchema` and `WORKFLOW_PLUGIN_TOOLS`.
- Add unit tests and update MCP workflow documentation and skill guidance.

---

## 3. Acceptance Criteria

- [ ] Server startup opt-in flag or env var (e.g. --allow-exec / KATLUX_MCP_ALLOW_EXEC) is required before katlux_workflow_task executes npm run ai:check or ai:test; execution is refused by default when disabled.
- [ ] katlux_workflow_task in toolDefinitions.ts and katlux_batch in packages/katlux-mcp-core/src/index.ts declare destructiveHint: true.
- [ ] Obsolete force archive-bypass parameter is removed from WorkflowTaskSchema and WORKFLOW_PLUGIN_TOOLS in katlux-mcp-workflow.
- [ ] Unit tests cover default-off startup flag gating, opt-in execution, destructiveHint annotations, and schema cleanup.
