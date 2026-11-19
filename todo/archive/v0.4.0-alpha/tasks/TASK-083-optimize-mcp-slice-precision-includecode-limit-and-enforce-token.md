# [TASK-083] Optimize MCP Slice Precision (`includeCode` & `limit`) and Enforce Token-Efficient Agent Rules

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp-core`, `@katlux/mcp-helper`, `.agents/rules/rules.md`, `AGENTS.md`
- **Type**: `Tooling / DX`
- **Related Tasks**: BUG-097, DEBT-050
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Token telemetry from `npm run ai:tokens -- 1` on `BUG-097` (`302.0k` tokens across 374 steps) identified four primary drivers of excessive token consumption:

1. **Noisy `katlux_inspect_project` `slice` Outputs (36.0k tokens / 45 calls)**:
   - Calling `katlux_inspect_project({ scope: "slice", target: "<symbol>" })` without a tight `limit` or file filter matched 70–91 files via barrel imports and dumped ~800 tokens of unrelated `CacheProvider` / `DataProvider` classes per call.
   - `includeCode: true` with a tight `limit` was under-utilized, causing 105 follow-up `read_file` calls (`134.3k` tokens, 44% of session total).
2. **Broad File Sweeps Instead of Exact Cited Line Reads (`134.3k` tokens / 105 `read_file` calls)**:
   - Even when the task description or test failure stack trace provided exact line numbers (e.g. `CWebCryptoAESCBCProvider.ts:358-429`), large 120–200 line chunks of 600+ line files were read upfront.
3. **Fragmented Micro-Edits (`89` `edit_file` calls)**:
   - Files such as `CECDHEncryptionProvider.ts` (10x) and `reencryptDataset.spec.ts` (9x) were edited via many small single-hunk `edit_file` calls instead of 1–2 consolidated contiguous replacements per file, multiplying planner reasoning and tool-call overhead.
4. **Multi-Concern Bundled Tasks**:
   - Bundling 5 distinct audit findings (`M4, M5, m1, m2, m6`) into a single ticket forced 5 cipher implementations and 15 legacy test files into a single conversation context window.

---

## 2. Scope & Requirements

- 1. **MCP `slice` Precision & `includeCode` / `limit` Tuning (`@katlux/mcp-core` & `@katlux/mcp-helper`)**: Filter barrel-induced transitive noise from `scope: "slice"`, enforce a sensible default `limit`, and optimize `includeCode: true` to return tight symbol bodies with line numbers.
- 2. **Agent Rule Hardening (`AGENTS.md` & `.agents/rules/rules.md`)**: Codify exact-line reading (`±25` lines when line numbers are given), `includeCode: true` + `limit` parameters on `katlux_inspect_project`, consolidated `edit_file` calls (max 1–2 per file), and the Single-Concern Task Splitting mandate.

---

## 3. Acceptance Criteria

- [x] Audit why `katlux_inspect_project({ scope: "slice", target: "<symbol>" })` returns 70–90 loosely related files (such as `CacheProvider` and `DataProvider` barrel re-exports) and tighten default `slice` relevance ranking / filtering so only direct definitions and direct call sites are returned by default.
- [x] Add a compact default `limit` (e.g. `limit: 10`) on `scope: "slice"` and `scope: "tests"` queries and support `includeCode: true` with bounded line windows around matched symbols so agents can inspect target code in one MCP call without follow-up `read_file` sweeps.
- [x] Support `file:line` or `target: "path/to/file.ts:L100-L150"` in `katlux_inspect_project` (`scope: "slice"`) to return exact bounded snippets with zero unrelated file noise.
- [x] Update `.agents/rules/rules.md` and `AGENTS.md` to enforce: (a) narrow `target` + `limit` / `includeCode` usage, (b) reading only exact cited line ranges (`±25` lines) when task specs or stack traces provide line numbers, (c) consolidating `edit_file` calls into 1–2 contiguous edits per file, and (d) enforcing the Single-Concern Task Rule (splitting multi-concern tasks before implementation).
