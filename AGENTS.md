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
4. **`run_command` is reserved strictly for**: `npm run ai:test`, `npm run ai:check`, build scripts, and git operations.
