# [TASK-255] Research: Plugin adapter system for external issue trackers and 3rd-party npm adapters in workflow MCP

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/mcp-workflow` (`packages/katlux-mcp-workflow/**`)
- **Type**: `Research`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-15T16:05:08.430Z
- **Updated**: 2026-12-15

---

## 1. Objective

Currently `@katlux/mcp-workflow` is tightly coupled to local workspace markdown files via `WorkspaceFS`, `parser.ts`, and `indexManager.ts`. Users who manage issues in external tracking systems (e.g., GitHub Issues, Linear, Jira, GitLab) cannot connect workflow MCP tools to those systems, nor can developers author or install custom or 3rd-party npm workflow adapters.

Before designing or implementing an adapter architecture, we must evaluate feasibility and key blockers:
- Safe loading of 3rd-party npm adapters without executing untrusted workspace `node_modules` code.
- Semantic mismatches with canonical statuses, sequential IDs, checklists, `archive`/`doctor`, and the concern gate.
- Prompt injection risks from public remote issues, credential/secret isolation, API rate limits/offline behavior, async refactoring of `handleWorkflowTask`, and `openWorldHint`/`destructiveHint` updates.

---

## 2. Scope & Requirements

- Evaluate extracting a storage/tracker adapter contract and capability flags from `packages/katlux-mcp-workflow/src/tools/workflowTask.ts` and `workflowInspect.ts` while keeping local markdown as the built-in default adapter
- Assess how 3rd-party npm workflow adapters can be configured, registered, and loaded safely under strict anti-workspace-execution plugin boundaries
- Analyze domain model mapping, credential/secret handling, untrusted remote content tagging, rate limiting, and error/fallback behavior for API-backed issue trackers

---

## 3. Notes

Research task only: evaluate feasibility, trade-offs, and pitfalls before designing or implementing adapters. Local markdown task storage must remain the zero-config default.

---

## 4. Notes

### Key Concerns & Risks Identified (Pre-Design)

1. **Security & 3rd-Party npm Plugin Loading (RCE Boundary)**
   - The MCP host intentionally forbids auto-discovering or executing plugins from workspace `node_modules` or `packages/` to prevent arbitrary code execution when opening untrusted repositories.
   - If a repository config specifies a 3rd-party npm adapter package and workflow MCP blindly `import()`s it from workspace dependencies, opening a malicious repo becomes an RCE vector.
   - Needs explicit user/host opt-in (e.g., explicit CLI `--plugin` / adapter flags or server-install allowlists) or process/sandbox isolation.

2. **Schema & Semantic Mismatches Across Issue Trackers**
   - Workflow MCP enforces strict Katlux conventions: sequential `TASK`/`BUG`/`DEBT`/`RFC` IDs, `parentId` subtasks, 4 canonical statuses (`[ ] TODO`, `[~] IN PROGRESS`, `PAUSED (Feature Freeze)`, `[x] CLOSED`), mandatory acceptance-criteria close gates, `action="archive"` by milestone, `action="doctor"`, and `enforceOneTaskOneConcernGate` (which inspects local file paths).
   - External trackers (GitHub Issues, Linear, Jira, GitLab) have tracker-assigned keys, custom workflows/labels, often no native acceptance-criteria checklists, and no `INDEX.md` or local archive semantics.
   - Requires explicit adapter capability flags (e.g., `supportsArchive`, `supportsDoctor`, `supportsSubtasks`, configurable status maps) and clear unsupported-action behavior.

3. **Prompt Injection from Untrusted / Public Issues**
   - Public issue trackers allow arbitrary external users to file issues/comments. Returning unframed remote issue bodies or comments into LLM context is a high-risk prompt-injection surface.
   - Remote adapters must preserve strict untrusted-content framing (`untrustedTextResult`), field allowlisting, truncation, and sanitization.

4. **Auth, Secrets & Repo Config Separation**
   - Repo-committed configuration (tracker type, org/project slug, status mappings) must stay strictly separate from credentials (PATs, OAuth tokens, API keys in env vars / MCP host `env` / OS keychain), and secrets must never leak in errors or tool outputs.

5. **Direct Pass-Through vs. Two-Way Sync**
   - Two-way sync with local markdown introduces split-brain conflicts, ID mapping tables, and stale `INDEX.md` state.
   - Direct API pass-through avoids sync conflicts, but faces API rate limits, network latency, offline failures, and bloated payloads that can exceed `KATLUX_MCP_BUDGET` unless paginated and projected concisely.

6. **Sync-to-Async Refactor & MCP Tool Annotations**
   - `handleWorkflowTask` (`packages/katlux-mcp-workflow/src/tools/workflowTask.ts`) is currently synchronous and must become `async` for network I/O.
   - `openWorldHint` (currently `false` in `packages/katlux-mcp-workflow/src/toolDefinitions.ts`) and `destructiveHint` semantics change once tools mutate external remote systems.

7. **Future Splitting Note**
   - Keep this as a single research/reminder ticket for now; split into separate implementation tasks (e.g., adapter interface refactor, host/CLI registration, built-in local adapter extraction, first remote adapter) after open source if we decide to proceed.

---

## 5. Acceptance Criteria

- [ ] Document feasibility and architectural options for abstracting workflow storage behind a pluggable adapter interface (local markdown default vs. API-backed trackers)
- [ ] Analyze loading and security boundaries for 1st-party and 3rd-party npm adapters without executing untrusted workspace code
- [ ] Evaluate schema and capability mismatches across external issue trackers (statuses, ID allocation, checklists, subtasks, milestones, and concern-gate rules)
- [ ] Identify operational and security risks for remote API adapters (auth/secrets, prompt injection in remote issue bodies, rate limits, offline/latency, and destructiveHint semantics)
- [ ] Produce a go/no-go recommendation and split-ready phased plan for post-opensource adapter work
