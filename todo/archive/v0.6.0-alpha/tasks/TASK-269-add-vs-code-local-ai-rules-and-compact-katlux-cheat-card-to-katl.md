# [TASK-269] Add VS Code local AI rules and compact Katlux cheat card to katlux-ai-init

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/bin/ai-init.mjs`)
- **Type**: `Feature`
- **Related Tasks**: TASK-245, TASK-257
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:40:03.832Z
- **Updated**: 2026-12-17
- **Closed At**: 2026-12-17T19:28:13.687Z

---

## 1. Objective

Local 7B-32B AI models in VS Code (such as Qwen-Coder via Continue, Cline/Roo, or Copilot Ollama) fail to recognize or use Katlux because packages/katlux-toolkit/bin/ai-init.mjs only generates AGENTS.md and Copilot-only .vscode/mcp.json. Because Katlux uses Zero-Import (no import statements for K* components in .vue files) and Continue/Cline/Copilot-Ollama look for .continuerules, .clinerules, and .github/copilot-instructions.md, local models do not realize Katlux exists and output raw HTML instead.

---

## 2. Scope & Requirements

- Extend packages/katlux-toolkit/bin/ai-init.mjs with --continue, --cline, and --local support (integrated with --vscode / --all) generating .continuerules, .continue/mcpServers/katlux.yaml, .clinerules, and .github/copilot-instructions.md
- Author a token-capped (~350-token) Katlux Local AI Cheat Card template giving small local models immediate awareness of auto-imported K* components, C*DataProviders, Pug/token rules, node_modules ban, and MCP lookup triggers

---

## 3. Acceptance Criteria

- [x] katlux-ai-init in packages/katlux-toolkit/bin/ai-init.mjs supports generating local AI rules and MCP configs for VS Code ecosystems (.continuerules and .continue/mcpServers/katlux.yaml for Continue, .clinerules for Cline/Roo, and .github/copilot-instructions.md for Copilot BYOK/Ollama).
- [x] Generated local AI rules embed a compact (~350-token) always-on Katlux Local AI Cheat Card listing core K* components, C*DataProvider classes, Zero-Import recognition rules, Pug + CSS variable standards, the node_modules prohibition, and direct MCP tool call examples.
- [x] Existing user-customized rule files are preserved non-destructively unless --force is passed.
- [x] Unit tests verify non-destructive scaffolding and exact token budget of the local AI cheat card across Continue, Cline, and Copilot targets.
