# [TASK-264] Add RAM-indexed workspace file and text lookup scope to katlux_inspect_project

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/src/tools/**`)
- **Type**: `Feature`
- **Related Tasks**: TASK-256
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:40:02.801Z
- **Updated**: 2026-12-17
- **Closed At**: 2026-12-17T13:16:29.487Z

---

## 1. Objective

When shell grep and find commands are prohibited to save tokens, katlux_inspect_project in packages/katlux-mcp-core/src/tools/inspectProject.ts currently returns 0 matches for non-AST workspace files and text literals (such as root/package markdown docs, bin/*.mjs CLI scripts, package.json script entries, or template prose). In addition, Vue SFC slice outputs do not print top-level <template>, <script>, and <style> [Lstart-Lend] boundaries directly.

---

## 2. Scope & Requirements

- Add a RAM-indexed workspace file and bounded text lookup capability in packages/katlux-mcp-core/src/tools/inspectProject.ts and fileClassifier.ts covering .md, .mjs, and config files while strictly blocking node_modules and secret-denylisted paths
- Surface SFC <template>, <script>, and <style> [Lstart-Lend] section headers in slice and components output formatters

---

## 3. Acceptance Criteria

- [x] katlux_inspect_project supports a RAM-indexed file and bounded literal/text lookup mode over workspace files (including .md docs, bin/*.mjs scripts, and config files) while strictly excluding node_modules and secret-denylisted paths.
- [x] Vue SFC slice and components outputs surface exact <template>, <script>, and <style> block [Lstart-Lend] line ranges so AI agents can read targeted sections in one bounded call.
- [x] Results respect KATLUX_MCP_BUDGET token caps and redact sensitive values.
- [x] Unit tests verify CLI script discovery, markdown text lookup, SFC section ranges, and zero leakage from node_modules or secret files.
