# [BUG-043] Flat Provider Re-decrypts on Every Render Cycle & Overwrites `_rowMap` with Plaintext on `pageSize <= 0`

- **Status**: `[ ] TODO`
- **Priority**: `P2 (High / Performance & Data Integrity)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CFlatClientDataProvider.ts`, `CTreeClientDataProvider.ts`
- **Related Files**: `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts:222-234`, `packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts:32, 560-588`
- **Assignee**: Unassigned

---

## Description

1. **Redundant Render-Time Decryption**:
   - In `CFlatClientDataProvider`, on every page change, `updateMap`, or toggle notification loop, `pageSlice` runs PBKDF2 key derivation and AES decryption for every record in the viewport from scratch.
   - By contrast, `CTreeClientDataProvider` maintains a decrypted cache (`_decryptedCache`), preventing CPU spikes and PBKDF2 thrashing.

2. **`_rowMap` Inconsistency on `pageSize <= 0`**:
   - When `pageSize <= 0` (unpaged mode where all records are displayed), `CFlatClientDataProvider` overwrites `_rowMap` with plaintext records.
   - In paged mode, `_rowMap` preserves encrypted ciphertext envelopes.
   - Consequently, downstream consumers of `virtualRows` receive inconsistent data types depending on pagination mode: plaintext records in unpaged mode, and raw ciphertext envelopes in paged mode.

---

## Acceptance Criteria

1. **LRU / Decrypted Row Cache in `CFlatClientDataProvider`**:
   - Align `CFlatClientDataProvider` with `CTreeClientDataProvider` by caching decrypted rows by record ID and salt/key version to avoid re-decrypting identical records on every render.
2. **Consistent `_rowMap` Data Invariant**:
   - Ensure `_rowMap` holds a consistent representation regardless of `pageSize`. Encrypted envelopes must remain encrypted at rest, and decrypted projections must be resolved through a unified getter/accessor.
3. **Automated Unit Tests**:
   - Verify in `CFlatClientDataProvider.spec.ts` that changing pages or re-rendering uses cached decrypted records without invoking crypto decrypt methods repeatedly.
