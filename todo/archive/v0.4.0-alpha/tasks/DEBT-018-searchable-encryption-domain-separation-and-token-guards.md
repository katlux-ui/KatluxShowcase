# [DEBT-018] Searchable Encryption Domain Separation, Index Migration & Sorting Guards (Minor Audit Findings)

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low / Hardening & Technical Debt)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` / `CSearchIndex.ts`, `CKeyManager.ts`, `reencryptDataset.ts`, `RFC-001`
- **Related Audit Findings**: Security Audit - Şifreleme Minörleri (Aranabilir)
- **Assignee**: Closed

---

## Description

The security audit identified secondary domain separation, contract alignment, and data consistency items in the searchable encryption and indexing layer:

### 1. Cryptographic Domain Separation
- **Cross-Field & Cross-Type Token Collision**:
  Currently, `computeBlindIndex(val, key)` computes `HMAC(val, key)` without domain separation:
  - If a 3-character value (e.g. `"NYC"`) is equality-hashed, its equality token is identical to its trigram token:
    `HMAC("nyc", key) === computeTrigrams("nyc")[0]`.
  - If multiple fields share an HMAC key (e.g. `billing_city` and `shipping_city`), `"nyc"` produces the exact same hash token in both columns. An observer inspecting the database or network query tokens can correlate that `billing_city == shipping_city`.
  - **Remedy**: Incorporate domain separation into HMAC token generation:
    `token = HMAC("${fieldName}:${tokenType}:${normalizedValue}", key)`
    where `tokenType` is `'eq'` for exact match or `'tri'` for substring trigrams.

### 2. Sorting on Encrypted Columns
- **Silent No-Op Sorting**: Clicking column headers to sort on an AES-GCM encrypted column currently results in a silent no-op or meaningless alphabetical sorting of random Base64 IV/ciphertext bytes.
- **Remedy**: Emit a development warning when attempting to sort on an encrypted field, or document that order-preserving range queries (`TASK-031` shadow buckets) are required for sorting.

### 3. Pre-Indexed Ingest Validation
- **Token Shape Verification**: When pre-computed `_bidx` tokens are ingested via `indexPreEncryptedRows`, the provider blindly trusts the input without validating its shape.
- **Remedy**: Validate that ingested `_bidx` strings conform to valid 64-character lowercase hexadecimal HMAC-SHA256 tokens (`/^[a-f0-9]{64}$/`).

### 4. Trigram Index Migration
- **Orphaned Substring Search on Rotation**: `reencryptBatch` migrates `_bidx` equality tokens, but does not re-index trigram columns. When HMAC keys are rotated, substring searches on migrated records fail to find matches.
- **Remedy**: Add trigram column re-generation support in `reencryptBatch`.

### 5. RFC vs Implementation Documentation Parity
- **Bloom Filter vs Full Set**: `RFC-001` specifies a "trigram Bloom filter with configurable false positive rate", but the actual implementation in `CSearchIndex.ts` stores a full `Set` / array of hashed trigram strings.
- **Remedy**: Update `RFC-001` to accurately describe the deterministic trigram token set implementation.

---

## Acceptance Criteria

1. [x] **Domain-Separated Blind Index Tokens**:
   - Update `CKeyManager.computeBlindIndex` to accept optional domain context:
     `computeBlindIndex(value, key, { field?: string, type?: 'eq' | 'tri' })`.
   - Prevent cross-field token equality and token-type collisions.
2. [x] **Sorting Guard**:
   - In `ADataProvider.setSortList()`, warn in development if any sort field corresponds to an encrypted column without a shadow bucket.
3. [x] **Ingest Validation**:
   - Verify that incoming pre-computed blind index tokens match `/^[a-f0-9]{64}$/`.
4. [x] **Trigram Migration Support**:
   - Extend `reencryptBatch` to accept `trigramFields?: string[]` and recompute trigram hashes under the target key.
5. [x] **Documentation Alignment**:
   - Synchronize `RFC-001-encrypted-search-and-filtering.md` to reflect the actual trigram set implementation.
