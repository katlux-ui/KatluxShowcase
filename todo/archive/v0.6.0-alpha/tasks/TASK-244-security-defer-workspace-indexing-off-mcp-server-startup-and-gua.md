# [TASK-244] Security: Defer workspace indexing off MCP server startup and guard remaining JSON parses

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/src/index.ts`)
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:52:47.694Z
- **Updated**: 2026-12-18
- **Closed At**: 2026-12-18T11:34:12.644Z

---

## 1. Objective

Even with per-file CPU deadlines and ReDoS bounds in place, `startServer` in `packages/katlux-mcp-core/src/index.ts:268-271` still unconditionally invokes `schedulePrewarm(cwd, ...)` at server startup, allowing an adversarial workspace to trigger indexing CPU work immediately upon connection before any tool call. In addition, workspace manifest reads in `pathConfinement.ts:267,291` and `externalTypes.ts:88` still invoke raw `JSON.parse` rather than `safeJsonParse`.

---

## 2. Scope & Requirements

- Make `schedulePrewarm` in `packages/katlux-mcp-core/src/index.ts` opt-in via CLI flag or env variable so indexing is deferred until the first inspection tool call by default.
- Replace remaining raw `JSON.parse` calls on untrusted workspace manifests in `packages/katlux-mcp-core/src/utils/pathConfinement.ts` and `packages/katlux-mcp-core/src/introspection/scanner/externalTypes.ts` with `safeJsonParse`.
- Add unit tests verifying lazy startup and bounded manifest parsing.

---

## 3. Notes

Deferred startup workspace prewarm behind `--prewarm` / `KATLUX_MCP_PREWARM` (default off) via shared `cliFlags.ts` helpers, replaced raw `JSON.parse` manifest reads in `pathConfinement.ts` with `safeJsonParse` + `DEFAULT_MAX_JSON_BYTES` stat guard (noting `externalTypes.ts` no longer performs manifest reads or `JSON.parse` since commit `b922def0`), added unit tests in `startupPrewarm.spec.ts` and `securityParsingBounds.spec.ts`, and updated `README.md`, `SKILL.md`, and `apps/showcase/pages/mcp/core.vue`.

---

## 4. Acceptance Criteria

- [x] MCP server startup in packages/katlux-mcp-core/src/index.ts does not automatically crawl or index the workspace before a tool call unless prewarm is explicitly opted in.
- [x] Remaining raw JSON.parse calls on workspace package manifests in pathConfinement.ts and externalTypes.ts use safeJsonParse with depth and size bounds.
- [x] Unit tests verify startup performs no eager workspace indexing by default and deeply nested manifests are safely rejected via safeJsonParse.
