# Agent Context and Guidelines

This file serves as the main entry point for AI agents to understand the workspace structure and guidelines.

- [Project Rules](.agents/rules/rules.md)
- [Katlux Skills Index](.agents/skills/KATLUX_INDEX.md)

## 🛑 MANDATORY TOOL GATEKEEPER
Before running any codebase inspection or exploration:
1. **NEVER run `grep`, `egrep`, `rg`, `find`, or `git grep` via `run_command`** for codebase or symbol exploration. Emitting raw grep/find commands is a strict rule violation.
2. **For component, prop, slot, provider, type, or token lookup**:
   -> Call `call_mcp_tool(katlux, katlux_query, { query: "<prefix>:<Name>" })`
3. **For usage sites, line ranges [Lstart-Lend], or routes**:
   -> Call `call_mcp_tool(katlux, katlux_inspect_project, { scope: "slice", target: "<symbol>" })`
4. **For task browsing, filtering, sorting, or lifecycle management (`todo/**`)**:
   - **List / Filter / Sort Tasks (Compact ID + Title only)**: Call `call_mcp_tool(katlux, katlux_workflow_inspect, { action: "list", status, priority, milestone, relatedTask, component, sortBy: "priority" | "id" })`.
   - **Full Single-Task Details**: Call `call_mcp_tool(katlux, katlux_workflow_inspect, { action: "get", id: "<TASK-ID>" })` to inspect a specific task's problem, scope, and acceptance criteria.
   - **Mutate / Archive Tasks**: Call `call_mcp_tool(katlux, katlux_workflow_task, { action: "create" | "update" | "transition" | "archive", ... })`.
5. **Surgical `read_file` ONLY (Always pass `StartLine` & `EndLine`)**:
   - NEVER call `read_file` without `StartLine` and `EndLine` on source or test files unless creating/rewriting the entire file. Use the exact `[Lstart-Lend]` from `katlux_inspect_project` to read the target block (`30–120 lines`) in **one bounded call**.
   - NEVER re-read a file after editing it to verify changes — use `edit_file` return output or `git diff <file>` if needed.
6. **Pre-Implementation Spec Alignment**:
   - If a task spec contains architectural contradictions or touches 15+ files across packages, align with the user or batch the work before mass-reading/editing.
7. **`run_command` is reserved strictly for**: `npm run ai:test`, `npm run ai:check`, build scripts, and git operations.
