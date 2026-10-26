# [BUG-042] Client Providers Compare Raw Encrypted Envelopes in Local Filter & Sort (Equal/In Mismatch & Silent No-Op Sort)

- **Status**: `[ ] TODO`
- **Priority**: `P1 (Critical / Functional)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CFlatClientDataProvider.ts`, `CTreeClientDataProvider.ts`, `sortLogic.ts`
- **Related Files**: `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts:144-174`, `packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts:258-259, 416-419`, `packages/katlux-providers/services/DataProvider/sortLogic.ts:23-25`
- **Assignee**: Unassigned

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
