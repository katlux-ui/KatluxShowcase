# [TASK-193-13] Eliminate no-explicit-any in @katlux/mcp-core and @katlux/mcp-helper runtime src

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/mcp-core, @katlux/mcp-helper
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-12
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:12.231Z
- **Updated**: 2026-12-10
- **Closed At**: 2026-12-10T01:02:53.213Z

---

## 1. Objective

Resolve the 39 @typescript-eslint/no-explicit-any warnings across 13 runtime source files in packages/katlux-mcp-core/src (9 files, 18 warnings) and packages/katlux-mcp-helper/src (4 files, 21 warnings) without weakening MCP tool schemas or analyzer types.

---

## 2. Scope & Requirements

packages/katlux-mcp-core/src/** (9 files), packages/katlux-mcp-helper/src/** (4 files), and eslint.config.mjs override promotion

---

## 3. Acceptance Criteria

- [x] Replace unintended explicit any usages in packages/katlux-mcp-core/src (9 files, 18 warnings) with concrete types or unknown
- [x] Replace unintended explicit any usages in packages/katlux-mcp-helper/src (4 files, 21 warnings) with concrete types or unknown
- [x] Promote @typescript-eslint/no-explicit-any to error for packages/katlux-mcp-core/src/** and packages/katlux-mcp-helper/src/** in eslint.config.mjs
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
