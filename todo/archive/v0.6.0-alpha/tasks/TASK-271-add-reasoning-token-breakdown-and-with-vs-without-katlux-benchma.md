# [TASK-271] Add reasoning-token breakdown and With-vs-Without Katlux benchmark comparison to ai:tokens

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/bin/ai-tokens/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:40:04.245Z
- **Updated**: 2026-12-17
- **Closed At**: 2026-12-17T20:12:10.820Z

---

## 1. Objective

Currently packages/katlux-toolkit/bin/ai-tokens/transcriptParser.mjs merges step.thinking reasoning tokens directly into outputTokens, sums step characters linearly without modeling multi-turn context-window compounding, and has no side-by-side A/B comparison mode or standardized benchmark task suite to compare token consumption With Katlux versus Without Katlux.

---

## 2. Scope & Requirements

- Separate reasoning/thinking tokens from outputTokens and add cumulative multi-turn input context accounting in packages/katlux-toolkit/bin/ai-tokens/transcriptParser.mjs and adapters
- Add --compare <baseline> <katlux> reporting in packages/katlux-toolkit/bin/ai-tokens/cliViews.mjs and reportGenerator.mjs along with a standardized With-vs-Without Katlux benchmark specification

---

## 3. Notes

Implemented reasoning-token separation, cumulative multi-turn API-billed input context accounting, --compare <baseline> <katlux> A/B delta reporting, and the standardized 5-task benchmark specification in docs/benchmarks/with-vs-without-katlux.md. Verified with ai:check (13 targets, 0 errors) and ai:test (515 files / 3743 tests passing).

---

## 4. Acceptance Criteria

- [x] transcriptParser.mjs and IDE adapters separate reasoning/thinking tokens from output code/reply tokens and compute cumulative multi-turn API-billed input context tokens alongside raw step payload tokens (reading native IDE usage fields when available).
- [x] cliViews.mjs and reportGenerator.mjs support a --compare <baseline> <katlux> mode rendering side-by-side deltas for cumulative input tokens, output tokens, reasoning tokens, turn count, MCP calls, and touched LOC.
- [x] A documented, reproducible benchmark prompt suite defines identical app tasks to run With Katlux (+ MCP) versus Without Katlux (plain Vue/Nuxt) for fair A/B comparison.
- [x] Unit tests verify reasoning-token separation, cumulative context calculation, and --compare report output.
