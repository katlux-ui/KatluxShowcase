# [TASK-103] Support --ide parameter and multi-IDE adapters in ai-tokens script

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/bin/ai-tokens.mjs`, `packages/katlux-toolkit/bin/ai-tokens/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

`ai-tokens.mjs` currently only parses Antigravity IDE transcripts (`transcriptParser.mjs`). To make token usage and efficiency reporting useful across other AI IDEs (such as Cursor, Claude Code, Windsurf, or Codex), the script should accept an `--ide` parameter and dispatch to IDE-specific transcript/session adapters.

---

## 2. Scope & Requirements

- Add `--ide <name>` CLI parameter to `packages/katlux-toolkit/bin/ai-tokens/cliViews.mjs` (defaulting to `antigravity`)
- Extract a common session/transcript adapter interface in `packages/katlux-toolkit/bin/ai-tokens/`
- Implement adapters for additional AI IDEs (e.g., Claude Code, Cursor, Codex) that normalize into the shared `analyzeSession` / `generateWeekReport` structure
- Update help text and add unit tests for `--ide` routing and adapter normalization

---

## 3. Acceptance Criteria

- [x] `ai-tokens` CLI accepts an `--ide <name>` parameter (defaulting to `antigravity` for backward compatibility)
- [x] Parser/adapter interface normalizes IDE session/transcript data into the shared `analyzeSession` and `generateWeekReport` format
- [x] Support at least one additional AI IDE adapter (e.g., Cursor, Claude Code, or Codex) alongside Antigravity
- [x] Unit tests cover CLI `--ide` flag parsing and adapter normalization
