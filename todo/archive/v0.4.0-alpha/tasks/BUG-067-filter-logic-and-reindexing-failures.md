# BUG-067: Filter Logic & Re-Indexing Failures: Missing Client Between Operator, Numeric Type Confusion, Normalization Loss, and Migration Bypass

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P0` (Data Query & Integrity Vulnerability) |
| **Package** | `@katlux/providers` |
| **Subsystem** | In-Memory Filter Engine (`filterLogic`) / Re-Indexing Orchestrator (`reencryptDataset`) |
| **Affected Files** | `packages/katlux-providers/services/utils/filterLogic.ts`<br>`packages/katlux-providers/services/EncryptionProvider/reencryptDataset.ts`<br>`packages/katlux-providers/services/EncryptionProvider/types/search.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External review of the searchable encryption and filter logic subsystems discovered several high-impact correctness and data integrity bugs:

1. **Client `between` Filter Operator Completely Omitted (`filterLogic.ts:188-218`)**:
   - `applyOperator` handles `Equal`, `NotEqual`, `GreaterThan`, `GreaterThanOrEqual`, `LessThan`, `LessThanOrEqual`, `In`, `NotIn`, `Contains`, `StartsWith`, `EndsWith`, `Like`, `ILike`, `Regex`, but **completely omits `case EDataFilterOperator.Between`**.
   - As a result, any client-side verification or in-memory evaluation of a `between` filter falls into the `default` branch and returns `false`, silently returning 0 rows for all valid range queries.
2. **Type Confusion in `compareValues` Fallback (`filterLogic.ts:124-140`)**:
   - In `compareValues(a, b)`, when types of `a` and `b` differ (e.g. string `'100000'` vs numeric threshold `82000`), the function falls back to `String(a).localeCompare(String(b))`.
   - Lexicographical comparison evaluates `'100000' < '82000'` because `'1'` < `'8'`, causing numeric verification of salaries or dates to produce completely inverted, incorrect query results.
3. **Dataset Re-Indexing Drops Normalization Options & Missing Token Versioning (`reencryptDataset.ts:528-542`, `types/search.ts:140-190`)**:
   - During dataset migration/re-encryption via `reencryptBatch` / `reencryptDataset`, blind-index regeneration calls omit `locale` and `asciiFold` normalization options.
   - For applications with non-English locales (e.g. Turkish `tr-TR` where `İ` vs `i`, `I` vs `ı`), re-indexing quietly corrupts blind index tokens (e.g. `IŞIK` loses match capability after key rotation).
   - Generated tokens lack versioning tags, making it impossible to detect outdated or incompatible token hashes when normalization rules change.
4. **Key Migration Target Kid Skip Bypass (`reencryptDataset.ts:386-389`)**:
   - In `reencryptBatch`, the idempotency check:
     ```typescript
     if (envelope.kid === options.targetKid && !options.force) {
         skippedFields.push(field)
         continue
     }
     ```
     relies entirely on the untrusted `envelope.kid`. If a malicious or corrupted record contains a forged `kid: targetKid`, the record is skipped without decryption or validation, and the batch reports `success: true`.

---

## 2. Root Cause Analysis

### 2.1. Missing `EDataFilterOperator.Between` in `filterLogic.ts`
```typescript
// filterLogic.ts:188-218
switch (op) {
    case EDataFilterOperator.Equal: ...
    case EDataFilterOperator.GreaterThanOrEqual: ...
    // EDataFilterOperator.Between is MISSING!
    default:
        return false // Drops all between queries!
}
```

### 2.2. Mixed-Type Lexicographical String Coercion
```typescript
// filterLogic.ts:124-140
if (typeof a === 'number' && typeof b === 'number') {
    return a < b ? -1 : a > b ? 1 : 0
}
// If one is string and other is number, falls back to:
return String(a).localeCompare(String(b)) // '100000' < '82000' is true!
```

### 2.3. Missing Normalization Options in Re-Indexing
`reencryptDataset.ts` rebuilds blind index tokens using `computeWriteBlindIndex(val, keyring)` without forwarding `options.locale`, `options.asciiFold`, or `options.normalizer`.

---

## 3. Implementation Requirements

1. **Add `EDataFilterOperator.Between` Handling in `applyOperator` (`filterLogic.ts`)**:
   - Support array input `[min, max]` where `compareValues(itemVal, min) >= 0 && compareValues(itemVal, max) <= 0`.
2. **Numeric Coercion in `compareValues` (`filterLogic.ts`)**:
   - If either operand is a number (or a numeric string parseable via `Number()`), convert both to numeric values before comparison.
   - For dates or ISO strings, parse to epoch milliseconds before comparison.
   - Fall back to `localeCompare` only when both operands are non-numeric strings.
3. **Preserve Normalization Options During Re-Indexing (`reencryptDataset.ts`)**:
   - Pass `options.locale`, `options.asciiFold`, and custom normalizer into `computeWriteBlindIndex` during blind index re-computation.
   - Add schema/version identifier metadata to regenerated tokens.
4. **Harden Idempotency Check in `reencryptDataset.ts`**:
   - When skipping records with matching `envelope.kid === options.targetKid`, verify envelope integrity or require authenticated metadata proof under `strict: true`.

---

## 4. Verification & Testing Criteria

- [x] Unit tests for `filterLogic.ts`: verify `EDataFilterOperator.Between` correctly matches numbers between 50,000 and 100,000.
- [x] Unit tests for `compareValues`: verify `compareValues('100000', 82000) > 0` and `compareValues(82000, '100000') < 0`.
- [x] Re-indexing test with Turkish locale (`locale: 'tr'`): verify `IŞIK` re-indexes to the exact same blind index token as before key rotation.
- [x] Concurrency and idempotency test: verify forged `kid: targetKid` does not bypass re-encryption under `strict: true`.
- [x] Run full test suite: `npm run ai:test`.

