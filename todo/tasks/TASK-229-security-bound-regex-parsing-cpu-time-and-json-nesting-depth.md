# [TASK-229] Security: Bound regex/parsing CPU time and JSON nesting depth

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `@katlux/mcp-core` (`gitignore.ts`, `testAnalyzer.ts`, `redact.ts`, `cache.ts`)
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:56:03.840Z
- **Updated**: 2026-12-12
- **Closed At**: 2026-12-12T03:22:47.625Z

---

## 1. Objective

Hostile content causes unbounded CPU time and crashes:
- A single-line `.gitignore` pattern takes 8.9s.
- A step-definition regex in `testAnalyzer.ts`, a 230 KB single-line file, and `redact.ts` lock up for 10–39s.
- The 30s limit is only checked between files, and indexing runs at server startup.
- Deeply nested JSON in `cache.ts` causes an uncaught stack overflow.

Reference: `gitignore.ts:44-52`, `testAnalyzer.ts:587-624`, `redact.ts:114, 227`, `cache.ts:103`

---

## 2. Scope & Requirements

- Fix ReDoS / catastrophic backtracking in `gitignore.ts`, `testAnalyzer.ts`, and `redact.ts`.
- Enforce per-line/per-file timeouts or length bounds rather than only checking between files.
- Add depth/size guards to JSON parsing in `cache.ts` to prevent uncaught stack overflows.

---

## 3. Notes

Elevated from `post-opensource` to `v0.5.0-opensource` (Wave 2 — MCP Hardening) because MCP startup indexing on untrusted repositories exposes developers directly to `.gitignore`/`redact.ts` ReDoS lockups and deeply nested JSON stack overflows.

---

## 4. Acceptance Criteria

- [x] `.gitignore` pattern matching, `testAnalyzer` step-definition regexes, and `redact.ts` filters are safe from catastrophic backtracking / ReDoS on hostile or 230 KB single-line inputs.
- [x] CPU/time limits are enforced within file processing (not only between files).
- [x] `cache.ts` JSON parsing guards against deeply nested JSON without throwing an uncaught stack overflow.
- [x] Regression tests cover hostile `.gitignore`, large single-line files, `redact.ts`, and deeply nested JSON.
