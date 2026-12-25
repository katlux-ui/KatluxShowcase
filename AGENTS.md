# Agent Context and Guidelines

This file serves as the main entry point for AI agents to understand the workspace structure and guidelines.

- [Project Rules](.agents/rules/rules.md)
- [Katlux Skills Index](.agents/skills/KATLUX_INDEX.md)

## 🛑 MANDATORY TOOL GATEKEEPER
Before running any codebase inspection or exploration:
1. **NEVER read, list, search, or inspect `node_modules` (`node_modules/**`) via any file or command tool** (`read_file`, `list_dir`, `find_by_name`, `grep_search`, `run_command`, `ls`, `cat`, `find`, `grep`, `rg`, etc.). Resolve package versions, types, and APIs exclusively from workspace `package.json`/lockfiles or Katlux MCP tools (`katlux_query`, `katlux_inspect_project`).
2. **NEVER run `grep`, `egrep`, `rg`, `find`, or `git grep` via `run_command`** for codebase or symbol exploration. Emitting raw grep/find commands is a strict rule violation.
3. **For component, prop, slot, provider, type, or token lookup**:
   -> Call `call_mcp_tool(katlux, katlux_query, { query: "<prefix>:<Name>" })`
4. **For usage sites, line ranges [Lstart-Lend], exported types, or routes**:
   -> Call `call_mcp_tool(katlux, katlux_inspect_project, { scope: "slice", target: "<symbol>", limit: 5, includeCode: true })` (always pass a tight `limit` to avoid barrel-import noise, and use `includeCode: true` to avoid extra `read_file` calls).
   -> Before reading multiple files to locate exported interfaces/types or imports, call `katlux_inspect_project` with `scope: "types"` or `scope: "files"` + `text:` queries (e.g., `text:export interface`, `text:export type`).
5. **For task browsing, filtering, sorting, or lifecycle management (`todo/**`)**:
   - **List / Filter / Sort Tasks (Compact ID + Title only)**: Call `call_mcp_tool(katlux, katlux_workflow_inspect, { action: "list", status, priority, milestone, relatedTask, component, sortBy: "priority" | "id" })`.
   - **Full Single-Task Details**: Call `call_mcp_tool(katlux, katlux_workflow_inspect, { action: "get", id: "<TASK-ID>" })` to inspect a specific task's problem, scope, and acceptance criteria.
   - **Mutate / Archive Tasks**: Call `call_mcp_tool(katlux, katlux_workflow_task, { action: "create" | "update" | "transition" | "archive", ... })`. Both `"update"` and `"transition"` accept `criteriaUpdates`, `notes`, `tokensSpent`, and `status` together for single-call closeout.
6. **Surgical `read_file` & Exact Cited Line Numbers ONLY (`StartLine` & `EndLine` Mandatory)**:
   - When a task spec, compiler diagnostic, or test stack trace already provides line numbers (e.g. `file.ts:358-429`), read **ONLY those exact line numbers (`±20–25` lines)** — NEVER sweep the surrounding file in 120–200 line chunks.
   - Otherwise, use `[Lstart-Lend]` from `katlux_inspect_project` to read the target block (`30–120 lines`) in **one bounded call**. NEVER call `read_file` without `StartLine` and `EndLine`.
   - **NEVER read an entire file by passing `StartLine: 1, EndLine: <file-length>`.** When scanning a file for imports, exports, or top-level type declarations, read **only lines `1–50`**.
   - NEVER re-read a file after editing it to verify changes — use `edit_file` return output or `git diff <file>` if needed.
7. **Consolidated `edit_file` Calls (Max 1–2 per File)**:
   - Plan all changes for a file before editing and combine adjacent hunks into **1–2 contiguous `edit_file` calls per file**. NEVER make 5–10 separate micro-edits on the same file.
8. **`run_command` is reserved strictly for**: `npm run ai:test`, `npm run ai:check`, build scripts, and git operations.
9. **Mandatory Post-Update Docs, MCP & Skills Sync**: After any code, API, or behavior update (before closing a task), always check and update:
   - Affected showcase documentation pages (`apps/showcase/pages/**`)
   - Affected MCP manifests (`packages/katlux-mcp-helper/scripts/manifests/**`) and rebuild generated MCP data (`npm --workspace=@katlux/mcp-helper run build:manifests`)
   - Affected skill files (`.agents/skills/**`)
10. **No Internal Todo/Task IDs in Public Artifacts**: NEVER mention internal `todo/` paths or task/bug/debt/RFC IDs (e.g., `TASK-XXX`, `BUG-XXX`, `DEBT-XXX`, `RFC-XXX`) in showcase documentation pages (`apps/showcase/pages/**`), MCP manifests/tools (`packages/katlux-mcp-helper/**`), skill files (`.agents/skills/**`), test files (descriptions/comments), or test filenames. Describe the feature, contract, or behavior directly instead.
11. **Project Rules & Path Aliases**: Read [Project Rules](.agents/rules/rules.md) before making code changes. Never use deep relative imports (`../../..`); import centralized package types via `@katlux/<pkg>/types` (and use `export type *` in `unbuild`-bundled barrels).
12. **Turn & Prompt-Cache Optimization**:
    - **No Standalone Status Turns**: Never open a turn solely for a status/progress update or commentary; batch it in parallel with a real tool call, or omit it when entering closeout.
    - **Combined & Parallel Closeout**: Send final `criteriaUpdates`, `notes`, `tokensSpent`, and `status: "[x] CLOSED"` in **one** `katlux_workflow_task` call (`action: "update"` or `"transition"`), and run `git status -s` in parallel in that same turn instead of serial follow-up turns.
    - **No Redundant Closeout Re-Reads**: Do not re-read the task file or MCP tool schema at closeout; rely on the initial task read and the compact MCP response summary (`ID`, `Status`, `Criteria: X/Y checked`).
    - **No Polling on Background Builds**: Let `npm run ai:test` / `npm run ai:check` wait synchronously for completion when supported. If a command moves to the background, **do not** poll its status in a loop — wait for its single completion notification to avoid extra context re-reads and cache-TTL drift.
