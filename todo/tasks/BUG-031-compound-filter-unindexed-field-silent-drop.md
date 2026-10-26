# [BUG-031] Compound Filters Silently Drop Unindexed Fields Returning Unfiltered Records

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Major / Correctness)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CSearchIndex.ts`, `CFlatClientDataProvider.ts`
- **Related Files**: `packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts:258, 284, 321`, `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts:150-153`, `packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts:416-417`
- **Assignee**: Unassigned

---

## Description

In `CSearchIndex.ts` (and client data providers `CFlatClientDataProvider` and `CTreeClientDataProvider`), when evaluating compound filter trees containing both blind-indexed fields and unindexed fields, the search index evaluator returns `null` for unindexed fields or unsupported operators.

Inside an `and` junction:
```ts
// If a sub-clause returns null, it is treated as "no constraint / matches everything"
```
Because `null` is coerced to `true` / match-all:
1. An incoming filter such as:
   `{ and: [{ email: 'alice@example.com' }, { status: 'Active' }] }`
   where `email` is blind-indexed and `status` is a standard unencrypted column, evaluates solely against `email`.
2. The `status: 'Active'` condition is completely dropped from the query.
3. The query returns inactive and suspended users alongside active users, silently breaking authorization and business logic filters.

---

## Acceptance Criteria

1. **Hybrid Filter Evaluation**:
   - In compound queries involving both indexed encrypted fields and unindexed/plaintext fields:
     - Filter candidate rows matching the encrypted blind index first.
     - Evaluate all unindexed filter conditions against the decrypted row fields in memory.
   - Never treat an unhandled filter branch as a match-all inside an `AND` conjunction.
2. **Automated Unit Tests**:
   - Add tests in `CSearchIndex.spec.ts` evaluating mixed `{ and: [{ encryptedField: 'val' }, { plainField: 'expected' }] }` filters, ensuring rows with non-matching `plainField` values are strictly excluded.
