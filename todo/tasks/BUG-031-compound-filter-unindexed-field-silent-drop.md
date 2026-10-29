# [BUG-031] Compound Filters Silently Drop Unindexed Fields Returning Unfiltered Records

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Major / Correctness)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CSearchIndex.ts`, `CFlatClientDataProvider.ts`, `CTreeClientDataProvider.ts`, `filterLogic.ts`
- **Related Files**: `packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts`, `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts`, `packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts`, `packages/katlux-providers/services/utils/filterLogic.ts`
- **Assignee**: AI Agent
- **Completed At**: 2026-10-29T03:26:00+03:00

---

## Description

In `CSearchIndex.ts` (and client data providers `CFlatClientDataProvider` and `CTreeClientDataProvider`), when evaluating compound filter trees containing both blind-indexed fields and unindexed fields, the search index evaluator returns `null` for unindexed fields or unsupported operators.

Inside an `and` junction:
```ts
// If a sub-clause returns null, it is treated as "no constraint / matches everything"
```
Because `null` was coerced to `true` / match-all (`ev ? ev(row) : true`):
1. An incoming filter such as:
   `{ and: [{ email: 'alice@example.com' }, { status: 'Active' }] }`
   where `email` is blind-indexed and `status` is a standard unencrypted column, evaluated solely against `email`.
2. The `status: 'Active'` condition was completely dropped from the query.
3. The query returned inactive and suspended users alongside active users, silently breaking authorization and business logic filters.

---

## Acceptance Criteria

1. **Hybrid Filter Evaluation**:
   - In compound queries involving both indexed encrypted fields and unindexed/plaintext fields:
     - Filter candidate rows matching the encrypted blind index first.
     - Evaluate all unindexed filter conditions against the decrypted row fields in memory.
   - Never treat an unhandled filter branch as a match-all inside an `AND` conjunction.
2. **Automated Unit Tests**:
   - Add tests in `CSearchIndex.spec.ts` evaluating mixed `{ and: [{ encryptedField: 'val' }, { plainField: 'expected' }] }` filters, ensuring rows with non-matching `plainField` values are strictly excluded.

---

## Resolution Details

1. **Filter Normalization (`services/utils/filterLogic.ts`)**:
   - Added and exported `normalizeFilter(filter: any): IDataFilter | null` supporting standard `IDataFilter` ASTs, shorthand compound dictionaries (`{ and: [...] }`, `{ or: [...] }`, `{ nand: [...] }`, `{ nor: [...] }`), leaf property bags (`{ email: '...' }`), and field descriptors.
   - Updated `compareAnd`, `compareOr`, `evaluateFilter`, and `filterData` to handle shorthand filters without dropping them.

2. **Hybrid Filter Evaluator (`CSearchIndex.ts`)**:
   - Rewrote `createFilterEvaluator` and introduced `_compileEvaluator` and `_getRowFieldValue`.
   - In leaf and compound filters, checks are partitioned into blind-indexed HMAC token comparisons and in-memory plaintext evaluations using `applyOperator`.
   - Candidate rows matching the encrypted blind index are evaluated first; unindexed conditions are evaluated second in memory against candidate rows.
   - Conjunction strictness: eliminated `ev ? ev(row) : true` coercion. Sub-evaluators inside an `AND` conjunction must strictly evaluate to `true`, and null or unhandled branches evaluate to `false` (never match-all).
   - Enhanced `getEntry` to support falling back to `row.data` for tree nodes.

3. **Client Data Providers (`CFlatClientDataProvider.ts`, `CTreeClientDataProvider.ts`)**:
   - Updated filter activation checks (`filter.active !== false`) so shorthand compound filters without explicit `active: true` flags are properly routed to `searchIndex.createFilterEvaluator`.

4. **Testing & Verification**:
   - Added unit test suite in `CSearchIndex.spec.ts` covering mixed shorthand `{ and: [...] }`, standard `IDataFilter` compound, strict rejection of unhandled subfilters, mixed `or` filters, and range operators on unindexed fields (14/14 passed).
   - Added end-to-end integration test in `CFlatClientDataProvider.encryption.spec.ts` verifying that hybrid compound filters strictly exclude non-matching plaintext rows (11/11 passed).
   - Verified that all 42 test suites across `packages/katlux-providers` (619/619 tests) pass.
