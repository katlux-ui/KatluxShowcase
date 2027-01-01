# [TASK-279] Document negated-search performance characteristics on encrypted fields (MCP, showcase pages, skills)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: docs (`apps/showcase/pages/**`, `packages/katlux-mcp-helper/**`, `.agents/skills/**`)
- **Type**: `Documentation`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T22:21:24.636Z
- **Updated**: 2027-01-01
- **Closed At**: 2027-01-01T13:39:33.759Z

---

## 1. Objective

Negated substring (trigram) and range-bucket filters on encrypted fields (`not`, `nor`, `nand`, `ne`/`nin` on scalar substring input, negated range operators) cannot be evaluated exactly by a zero-knowledge server, because trigram and bucket indexes are candidate supersets. They are rewritten to a match-all stage-1 filter and resolved by post-decryption verification on the client. This is correct and secure (no plaintext or term information is sent for the negated clause) but has a performance cost that developers must be told about: the number of rows scanned per page is about page size divided by the fraction of rows that pass the filter, pages can come back short, totals are approximate, deep-page jumps may be unavailable or approximate, and `fetchAll` is capped. The cost depends on how common the negated term is, not on table size, so negating a rare term behaves like normal paging while negating a very common term degrades sharply. Developers need this guidance in every documentation surface so they can choose to avoid or accept the cost knowingly.

---

## 2. Scope & Requirements

- Document the behavior and cost model on encrypted fields: why negation falls back to match-all, what is and is not sent to the server, rows scanned per page, short pages, approximate totals, deep-page and `fetchAll` limits, and the bounded refill (`maxCandidateRefillPages`).
- Include a worked example (rare negated term vs. very common negated term, for a table of millions of rows with 50 rows per page) and clear do/don't guidance.
- Recommend mitigations: combine a negated clause with a positive server-evaluable clause (tenant, date range, status, blind-index equality) so the server narrows the scan; prefer server data providers with keyset pagination for large tables; avoid negated searches on very common terms; do not run encrypted searches during SSR unless explicitly intended; use a sensible minimum search length.
- Explain that negated blind-index equality (`ne`/`nin` with array input) is exact and does not have this cost, to avoid over-warning.
- Update showcase documentation pages under `apps/showcase/pages/**` (encryption, blind-index/trigram search and server data provider pages).
- Update MCP helper manifests under `packages/katlux-mcp-helper/scripts/manifests/**` (encryption/filter/provider entries and any tool guidance that AI assistants read) and rebuild with `npm --workspace=@katlux/mcp-helper run build:manifests`.
- Update skill files under `.agents/skills/**` (providers and encryption skills) with the same guidance.
- State the performance note in public docs as a documented limitation of zero-knowledge search, consistent with how comparable systems (client-side verification of candidate sets) work; do not claim server-side exact negation.
- Do not mention internal task, bug, debt or RFC IDs or `todo/` paths in any public documentation, manifest, skill or test file; describe behavior directly.
- If parallel refill has already landed when this is implemented, mention that it reduces latency (fewer sequential round trips) but not the number of rows scanned.

---

## 3. Notes

Updated all three documentation surfaces (showcase pages, MCP helper manifests/tool guidance, and provider/encryption skill files) to document negated-search performance characteristics on encrypted fields. Verified zero internal task/bug/debt/RFC IDs or `todo/` paths across 160 added lines. Rebuilt MCP manifests cleanly via `npm --workspace=@katlux/mcp-helper run build:manifests`. `npm run ai:check` passed across all 13 monorepo targets (0 errors). Full `npm run ai:test` ran all suites with 1 unrelated CPU-contention 15s timeout in `packages/katlux-providers/tests/DataProvider/CFlatServerDataProvider.parallel-refill.spec.ts` (line 147, randomized parity test); isolated rerun passed 16/16 tests (14.33s test runtime; no runtime or test code was modified).

---

## 4. Acceptance Criteria

- [x] Showcase pages document the negated-search cost model, limitations and mitigations with a worked rare-vs-common example
- [x] MCP helper manifests carry the same guidance and the generated MCP data is rebuilt cleanly
- [x] Skill files (providers and encryption) carry the same guidance
- [x] Docs distinguish exact negated blind-index equality from negated trigram and range filters
- [x] No internal task IDs or `todo/` paths appear in any public documentation, manifest, skill or test file
- [x] `npm run ai:check` passes
