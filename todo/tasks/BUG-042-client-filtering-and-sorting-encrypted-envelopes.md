# [BUG-042] Client Providers Compare Raw Encrypted Envelopes in Local Filter & Sort (Equal/In Mismatch & Silent No-Op Sort)

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (Critical / Functional)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CFlatClientDataProvider.ts`, `CTreeClientDataProvider.ts`, `sortLogic.ts`, `filterLogic.ts`, `AEncryptedClientProvider.ts`
- **Related Files**: `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts`, `packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts`, `packages/katlux-providers/services/utils/sortLogic.ts`, `packages/katlux-providers/services/utils/filterLogic.ts`
- **Assignee**: Completed

---

## Description

In client-side data providers (`CFlatClientDataProvider` and `CTreeClientDataProvider`), data records in `_allData` are kept in their encrypted form (ciphertext envelope objects `{ __encrypted: true, ciphertext, iv }`) at rest:

1. **Local Filtering on Encrypted Fields**:
   - When a user filters by an encrypted field (e.g. `Equal`, `In`, `Contains`), if a `searchIndex` is not configured or for operations not covered by blind index, `filterData()` directly compares the plaintext filter argument against the record's raw envelope object.
   - Because `{ __encrypted: true, ... } !== 'john@example.com'`, the filter never matches any rows, returning an empty dataset without warning.

2. **Local Sorting on Encrypted Fields**:
   - `sortData()` compares `a[field]` and `b[field]`. When these values are ciphertext envelope objects, JavaScript coerces them to `"[object Object]"`.
   - As `"[object Object]" === "[object Object]"`, comparisons evaluate to equal/false, causing sorting to silently become a no-op while visually indicating to the user that sorting was applied.

3. **Tree Provider Parity**:
   - `CTreeClientDataProvider` exhibits identical behavior when sorting or filtering node attributes across its hierarchy.

---

## Acceptance Criteria

1. **Decrypted Row Cache / Evaluation for In-Memory Client Filtering**:
   - For client-side providers where encryption keys reside in the client, provide an option or mechanism to evaluate filters against in-memory decrypted representations or blind index tokens.
   - If filtering is attempted on an encrypted field without a blind index or decrypted cache, log an informative warning rather than silently dropping all records.
2. **Explicit Sort Guard for Encrypted Fields**:
   - When sorting is requested on an encrypted field that lacks deterministic sortable shadow buckets (`TASK-031`), warn in development and do not execute raw object string comparisons.
3. **Automated Unit Tests**:
   - Add unit tests in `CFlatClientDataProvider.spec.ts` and `CTreeClientDataProvider.spec.ts` verifying that filtering and sorting on encrypted fields behave predictably and do not compare `[object Object]` envelopes.

---

## Resolution Summary

- **Decrypted Row Cache (`decryptedCache?: boolean`)**:
  - Added `decryptedCache?: boolean` configuration option to `IProviderEncryptionOptions`.
  - Added in-memory decrypted cache support (`_decryptedCache`, `getDecryptedRow`, `cacheDecryptedRow`, `populateDecryptedCache`) across `AEncryptedClientProvider`, `CFlatClientDataProvider`, and `CTreeClientDataProvider`.
  - Integrated decrypted row evaluation with `CSearchIndex.setDecryptedRowResolver` so that verification and local fallback filters seamlessly resolve plaintext without mutating encrypted data at rest in `allData`.
- **Ciphertext Comparison Guards**:
  - Added `isEncryptedPayload(val)` guards in `filterLogic.ts` (`compareEqual`, `compareContains`, `compareIn`, `compareValues`) to explicitly prevent coercive `"[object Object]"` comparisons and false matches.
  - Added sort guard in `sortLogic.ts` detecting encrypted field values without deterministic sortable shadow buckets (`TASK-031`), logging an informative console warning and skipping raw object comparisons.
  - Added developer warning via `warnIfEncryptedFilterWithoutSupport()` when filtering targets encrypted fields without a configured `searchIndex` or `decryptedCache`.
- **Tree Provider Hierarchy Parity**:
  - Implemented `decryptedCache` node mapping and filtering across nested hierarchies in `CTreeClientDataProvider`.
  - Fixed filter lifecycle delegation (`super.onFilterUpdated()`, `super.setFilter()`, `super.onSortUpdated()`, `super.setSortList()`) to preserve dirty-state tracking.
- **Unit Verification**:
  - Created `CFlatClientDataProvider.spec.ts` (4/4 passing) and `CTreeClientDataProvider.spec.ts` (3/3 passing), confirming sort guard warnings, filter warnings, prevention of `"[object Object]"` matches, and correct hierarchy evaluation under `decryptedCache`.
