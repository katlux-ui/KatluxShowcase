# [TASK-104] Add ai:check/ai:test completion gates, createdAt/closedAt timestamps, and tokensSpent to workflow MCP

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Component / Package**: `@katlux/mcp-workflow` (`packages/katlux-mcp-workflow/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

`katlux_workflow_task` currently lacks optional verification gates (`ai:check`, `ai:test`) on task completion, automatic `createdAt` / `closedAt` timestamps for cycle-time tracking, and `tokensSpent` recording on completion.

---

## 2. Scope & Requirements

- Add optional `runCheck` (`ai:check`) and `runTest` (`ai:test`) boolean parameters (default `false`) to `katlux_workflow_task` transition/completion flow, noting in schema/docs that they are recommended for coding tasks
- Automatically set `createdAt` (ISO-8601) on `create` and `closedAt` (ISO-8601) on `transition` to `[x] CLOSED` in task metadata/frontmatter
- Add optional `tokensSpent` recording on task completion (via parameter or reachable session/transcript data)
- Add unit tests in `packages/katlux-mcp-workflow` for completion gates, timestamps, and `tokensSpent`

---

## 3. Acceptance Criteria

- [x] `katlux_workflow_task` accepts optional `runCheck` (`ai:check`) and `runTest` (`ai:test`) boolean parameters on completion (default `false`, documented as recommended for coding tasks)
- [x] Tasks automatically record `createdAt` on creation and `closedAt` when transitioned to `[x] CLOSED`
- [x] Task completion supports recording `tokensSpent` when token usage data is available or provided
- [x] Unit tests cover the new parameters, timestamp lifecycle, and token recording behavior
