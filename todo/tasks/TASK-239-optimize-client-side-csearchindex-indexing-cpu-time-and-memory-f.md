# [TASK-239] Optimize client-side CSearchIndex indexing CPU time and memory footprint

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts`, `packages/katlux-providers/services/DataProvider/AEncryptedClientProvider.ts`)
- **Type**: `Performance`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:26:58.465Z
- **Updated**: 2026-12-17
- **Closed At**: 2026-12-17T23:17:17.947Z

---

## 1. Objective

Client-side searchable indexing in CSearchIndex and AEncryptedClientProvider._indexEncryptedRows incurs high CPU and heap overhead (benchmark: 2,000 rows x 3 fields -> ~250,000 tokens, ~7.2 s, ~26.6 MB). _indexEncryptedRows fires an unbounded Promise.all across every row at once, CSearchIndex.computeTrigramTokens calls WebCrypto HMAC-SHA256 for every trigram on every row with zero cross-row/per-field memoization (re-hashing repeated trigrams thousands of times), and each row retains its own Set<string> of full 64-character hex token strings instead of interned token IDs or an inverted posting index.

---

## 2. Scope & Requirements

- packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts and searchIndex/** — add bounded (field, trigram)/(field, term) HMAC memoization cleared on clearKeys()/dispose(), and replace duplicated per-row 64-char hex string sets with compact interned token IDs or inverted posting lists
- packages/katlux-providers/services/DataProvider/AEncryptedClientProvider.ts — chunk and throttle concurrent row indexing in _indexEncryptedRows with event-loop yields instead of unbounded Promise.all
- packages/katlux-providers/tests/EncryptionProvider/** and tests/DataProvider/** — add regression tests for query parity, HMAC deduplication call counts, memory/key cleanup on clearKeys()/dispose(), and chunked indexing
- Update affected showcase docs, MCP manifests (npm --workspace=@katlux/mcp-helper run build:manifests), and .agents/skills/katlux-providers/providers/encryption-searchable.md if public options or guarantees change

---

## 3. Notes

This task is a subtask of TASK-250.

Previously noted as deferred in TASK-213. Target benchmark from audit: 2,000 rows x 3 fields (~250,000 tokens) currently takes ~7.2 s and ~26.6 MB.

---

## 4. Acceptance Criteria

- [x] CSearchIndex deduplicates/memoizes repeated (field, trigram) and (field, term) HMAC derivations across rows, materially reducing WebCrypto sign calls and indexing latency on multi-thousand-row datasets
- [x] In-memory index storage avoids duplicating full 64-character hex strings per row/field (using interned token IDs, compact structures, or inverted posting lists) while preserving GC behavior and clearKeys()/dispose() memory hygiene
- [x] AEncryptedClientProvider._indexEncryptedRows bounds indexing concurrency in chunks instead of issuing an unbounded Promise.all across all rows simultaneously
- [x] Unit and regression tests verify 100% query parity (equality, trigram, negation, multi-field, range-bucket), HMAC call deduplication, cache purge on clearKeys()/dispose(), and measurable performance/memory improvement
- [x] Affected showcase docs, MCP manifests (npm --workspace=@katlux/mcp-helper run build:manifests), and skill files are updated; npm run ai:test and npm run ai:check pass
