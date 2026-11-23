# [TASK-128] Optimize Encrypted Sort and Pre-Encrypted Ingestion Decryption

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Performance / Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-22T23:01:17.824Z
- **Updated**: 2026-11-23
- **Closed At**: 2026-11-23T10:00:29.364Z

---

## 1. Objective

Consolidated from TASK-080 / BUG-106:
- CFlatClientDataProvider.ts:489-494 and CTreeClientDataProvider.ts:406-411 call await this.populateDecryptedCache(uncached) on the entire dataset in a single block on first encrypted sort even when sortable rangeBuckets[s.field] are configured.
- prepareIncomingEncryptedRows (encryptionBatchHelpers.ts:65-66) eagerly calls populateDecryptedCache(rows) on every incoming pre-encrypted batch.

---

## 2. Scope & Requirements

- Skip full-dataset populateDecryptedCache on encrypted sort when rangeBuckets[s.field] covers the sorted field(s).
- Stop eager batch-level populateDecryptedCache on pre-encrypted ingestion.
- Chunk/yield full-dataset decryption with isStale() guards when required.

---

## 3. Acceptance Criteria

- [x] Skip full-dataset populateDecryptedCache on encrypted sort in CFlatClientDataProvider and CTreeClientDataProvider when rangeBuckets[s.field] covers the sorted field(s).
- [x] Stop eager batch-level populateDecryptedCache(rows) in prepareIncomingEncryptedRows (encryptionBatchHelpers.ts) on pre-encrypted ingestion.
- [x] Chunk/yield full-dataset decryption with isStale() guards when full-dataset decryption is required.
- [x] Verify all existing encrypted DataProvider sort and ingestion tests pass.
