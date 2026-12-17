# [TASK-270] Add KATLUX_MCP_MODE=local flat tool schemas for local small-context AI models

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/src/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:40:04.030Z
- **Updated**: 2026-12-17
- **Closed At**: 2026-12-17T19:48:44.460Z

---

## 1. Objective

Local 7B-32B coding models (such as Qwen-Coder running under Ollama or llama.cpp GBNF grammar decoders) struggle with complex MCP tool schemas containing oneOf unions, nested polymorphic batch arrays, or 19+ optional parameters, and lose significant context budget when all full tool schemas are injected on every turn.

---

## 2. Scope & Requirements

- Add KATLUX_MCP_MODE=local handling in packages/katlux-mcp-core/src/index.ts and packages/katlux-mcp-helper/src/toolDefinitions.ts to flatten tool JSON schemas (eliminating oneOf unions and trimming parameter sprawl) and default to KATLUX_MCP_BUDGET=compact
- Verify total ListTools schema token footprint and local grammar compatibility with unit tests

---

## 3. Acceptance Criteria

- [x] Setting KATLUX_MCP_MODE=local automatically activates the compact output budget (KATLUX_MCP_BUDGET=compact) and simplifies tool input schemas to flat primitive/string properties with zero oneOf unions.
- [x] In local mode, tool count and schema token footprint are minimized so the full MCP tool list fits cleanly within 8k-16k local model context windows without Ollama/llama.cpp grammar-decoder failures.
- [x] Server instructions in local mode emit an ultra-short imperative prompt tailored for 7B-32B coding models.
- [x] Unit tests verify schema flatness (zero oneOf/anyOf), total ListTools JSON token size bounds, and full dispatch compatibility under KATLUX_MCP_MODE=local.
