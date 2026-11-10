# [BUG-026] Re-encryption Tool AAD Protocol Mismatch with Provider Envelope Standards

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Major / Migration)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `reencryptDataset.ts`
- **Related Files**: `packages/katlux-providers/services/EncryptionProvider/reencryptDataset.ts:30-35, 200-212, 236-242`, `docs/skills/encryption-key-management.md:143-160`
- **Assignee**: AI Agent

---

## Description

The batch re-encryption utility (`reencryptDataset.ts`) fails when attempting to re-encrypt datasets encrypted by standard Katlux providers:

1. **AAD Construction Discrepancy**:
   - Katlux providers in field mode (`fields`) always bind AAD using the format:
     `aad:<base>|record:<id>|ctx:<contextKey>|field:<fieldName>`
   - `reencryptBatch` only constructs AAD if `buildAad`, `baseAad`, or `aadFields` are explicitly provided in its options.
   - When constructing default AAD, it uses base `'katlux'` and does not sort fields or match provider delimiter conventions.
   - Decryption of existing provider-generated envelopes fails immediately with `ERR_REKEY_DECRYPT_FAILED`.

2. **No Error Summary or Skip Handling**:
   - The first decryption failure throws `ERR_REKEY_DECRYPT_FAILED` and halts the entire migration loop (`reencryptDataset.ts:236-242`).
   - There is no summary report, no dead-letter queue, and no option to skip or record corrupted rows.

---

## Acceptance Criteria

1. **Provider AAD Protocol Alignment**:
   - `reencryptBatch` must default to the exact AAD format used by Katlux DataProviders when migrating field-level encrypted rows.
2. **Resilient Migration Options**:
   - Introduce an `onRowError?: 'abort' | 'skip' | 'record'` option.
   - In `'skip'` mode, log the failed row, record the failure in a `failedRows: Array<{ id, field, error }>` result property, and continue migrating remaining rows.
3. **Automated Unit Tests**:
   - Add integration tests in `reencryptDataset.spec.ts` encrypting records using `CWebCryptoEncryptionProvider` / `CNodeCryptoEncryptionProvider` in field mode, then re-encrypting them via `reencryptBatch` without custom `buildAad` overrides.

---

## Resolution

- **Provider AAD Protocol Alignment**:
  - In `buildAadString`, updated `base = baseAad || ''` (removing the hardcoded `'katlux'` fallback), aligned `recordPart` with `_bindFieldAad` (`|record:${recordId}`), and sorted `aadFields` lexicographically (`[...aadFields].sort()`).
  - In `reencryptBatch`, automatically constructs default Katlux provider field-level AAD when `envelope.aad === true` or when `baseAad` / `aadFields` are specified, without requiring callers to pass manual `buildAad` functions.
- **Resilient Migration Options**:
  - Added `onRowError?: 'abort' | 'skip' | 'record'` to `IReencryptBatchOptions` and `IReencryptDatasetOptions` (default `'abort'`).
  - Added `failedRows: Array<{ id: any; field: string; error: Error | string }>` to `IReencryptBatchResult` and `IMigrationSummary`.
  - In `'skip'` and `'record'` modes, caught decryption/encryption failures on corrupted rows, logged warnings, recorded errors to `failedRows`, added fields to `skippedFields`, and continued processing remaining rows without halting the migration loop.
- **Automated Tests**:
  - Added 6 new unit tests in `reencryptDataset.spec.ts` (17 tests total passing) covering provider field re-encryption with `CWebCryptoEncryptionProvider` and `CNodeCryptoEncryptionProvider`, lexicographical sorting of `aadFields`, `onRowError: 'abort'`, `onRowError: 'skip'` with `failedRows`, and `reencryptDataset` orchestrator failure collection.
- **Documentation**:
  - Updated `.agents/skills/katlux-providers/providers/encryption-key-management.md` with details on `onRowError` and native provider AAD protocol alignment.
