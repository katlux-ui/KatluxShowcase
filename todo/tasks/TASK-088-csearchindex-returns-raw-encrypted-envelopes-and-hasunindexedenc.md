# [TASK-088] CSearchIndex Returns Raw Encrypted Envelopes and hasUnindexedEncryptedFilter Misses Unindexed Queries

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers (packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts, packages/katlux-providers/services/DataProvider/paginationBatchHelpers.ts)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

`CSearchIndex._getRowFieldValue` (`CSearchIndex.ts:352-370`) returns the raw `{ __encrypted: true }` envelope when `_decryptedRowResolver` returns `undefined`, and `hasUnindexedEncryptedFilter` (`paginationBatchHelpers.ts:152`) returns `false` even when the filter uses a `< minSearchLength` query or an operator not covered by `searchIndex` / `rangeBuckets`.

---

## 2. Scope & Requirements

Prevent `CSearchIndex._getRowFieldValue` from returning raw `__encrypted: true` envelopes and refine `hasUnindexedEncryptedFilter` to detect queries/operators that require plaintext evaluation.

---

## 3. Acceptance Criteria

- [x] In `CSearchIndex._getRowFieldValue` (`CSearchIndex.ts:344-377`), never return a raw encrypted envelope `{ __encrypted: true, ... }` when `_decryptedRowResolver(row)` returns `undefined`.
- [x] In `hasUnindexedEncryptedFilter` (`paginationBatchHelpers.ts:129-158`), return `true` whenever a filter on an encrypted field cannot be satisfied purely by the index without plaintext inspection (e.g. substring queries shorter than `minSearchLength`, regex/unsupported operators, or non-range operators on a field that only has `rangeBuckets`).
- [x] Add unit tests covering `CSearchIndex._getRowFieldValue` and `hasUnindexedEncryptedFilter` edge cases.
