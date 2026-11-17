# BUG-066: Searchable Encryption & Filter Rewriter: Range Query Empty Sets, Missing Domain Separation, Trigram Flattening, and Plaintext Injections

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P0` (Critical Cryptographic & Query Integrity Vulnerability) |
| **Package** | `@katlux/providers` |
| **Subsystem** | Searchable Encryption / Range Queries / Query Rewriter |
| **Affected Files** | `packages/katlux-providers/services/EncryptionProvider/rangeBucketing.ts`<br>`packages/katlux-providers/services/EncryptionProvider/rewriteEncryptedFilters.ts`<br>`packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts`<br>`packages/katlux-providers/services/EncryptionProvider/types/search.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External cryptographic and architectural evaluation of `@katlux/providers` identified several critical correctness and security failures in searchable encryption query rewriting and range evaluation:

1. **Range Queries Without `knownBuckets` Return `IN []` (`rangeBucketing.ts:426-460`, `rewriteEncryptedFilters.ts:161-162`)**:
   - For stepped, tiered, or date range bucketing, open-ended range queries (`>`, `>=`, `<`, `<=`) resolve to an empty Set when `knownBuckets` is not provided.
   - For example, documentation example `salary >= 82000` evaluates `getMatchingBuckets()` without `knownBuckets`, producing `matching = Set(0)`, which compiles to `salary__bucket: { in: [] }` (or `IN ()`), silently returning 0 rows from the database.
2. **Blind Index Rewriter Omits Field Domain Separation (`rewriteEncryptedFilters.ts:280`, `reencryptDataset.ts:528-530`)**:
   - `rewriteEncryptedFilters` computes equality blind indexes without `{ field, type: 'eq' }` domain separation context.
   - As a result:
     - `email` and `backup_email` with identical values generate identical tokens (cross-column correlation leak).
     - Rewritten queries cannot match tokens stored by `CSearchIndex` or `reencryptDataset`, which are domain-separated with field names, causing equality search queries to return 0 results.
3. **Multi-Key Trigram Rewrite Flattens Tokens Across All Keyring Keys (`rewriteEncryptedFilters.ts:223-235`, `encryption-searchable.md:177`)**:
   - Trigram candidate tokens across multiple keys in a keyring are flattened into a single array.
   - PostgreSQL / ORM query generation documented as `@>` ("contains all trigrams") fails completely because a row indexed under a single key never contains trigrams from other keyring keys.
4. **Negation Over Candidate Supersets Inverts False Positives Into False Negatives (`CSearchIndex.ts:819-830, 862-878, 1077-1088`)**:
   - Shadow buckets and trigrams provide candidate supersets designed to be pruned by post-decryption client verification.
   - Under `nand`, `nor`, or `not` negation operators, candidate supersets become candidate *subsets*. Pruning by removing unverified rows inverts: rows dropped as candidate false positives are actually valid matches that get permanently dropped (e.g., audit test `nor: [salary >= 82000]` dropped 76,000 valid records).
5. **Compound Dictionary Rewrite Leaks Plaintext Scalars (`rewriteEncryptedFilters.ts:398-415, 485-498`)**:
   - In compound filter dictionaries containing mixed scalar and object criteria, if any value is an object, scalar criteria (e.g. `email: 'alice@x.com'`) bypass blind-index encryption and return unmodified plaintext in the rewritten filter.
6. **Pure Bucket Fields Negation & Array In Inversion (`rewriteEncryptedFilters.ts:316-337`)**:
   - For pure bucket fields, `!=` sets `outOp = NotIn` on candidate matching buckets, excluding all other buckets and discarding every row; array `in` produces inverted or empty queries.

---

## 2. Root Cause Analysis

### 2.1. `rangeBucketing.ts` Missing Boundary Intervals
```typescript
// rangeBucketing.ts:426-460
// Only Equal, In, and Stepped Between are handled without knownBuckets!
// >, >=, <, <= fall through and return empty Set():
return matching // empty!
```
When `knownBuckets` is omitted, interval bounds (`[min, max]`, `[target, Infinity]`, `[-Infinity, target]`) must be dynamically generated from `config` (stepped min/max, date bounds, or tier thresholds).

### 2.2. `rewriteEncryptedFilters.ts` Blind Index Domain Omission
```typescript
// Line 280:
const tokens = await CKeyManager.computeMultiBlindIndex(val, keyring, options?.blindIndexOptions)
// Omits: { field, type: 'eq' }
```
`CKeyManager.computeBlindIndex` supports `{ field, type, kid }`. Passing empty field causes signature mismatch against ingest-time tokens generated with `field`.

### 2.3. Trigram Multi-Key Array Flattening
```typescript
// Line 223-235:
tokens.push(...keyTokens) // flattened into single array!
```
When multiple keys are present, the SQL rewriter cannot use a single `@>` with tokens from all keys. It must structure the query as `(field__trigrams @> tokens_key1 OR field__trigrams @> tokens_key2)`.

### 2.4. Compound Dictionary Plaintext Scalar Bypass
```typescript
// Line 398-415:
if (hasObjectCriteria) {
  // Only object criteria fields were processed; scalar fields were copied as-is!
}
```

---

## 3. Implementation Requirements

1. **Dynamic Interval Bucketing Without `knownBuckets` (`rangeBucketing.ts`)**:
   - Support open-ended comparison operators (`>`, `>=`, `<`, `<=`, `between`) by generating bounded interval bucket sequences up to a sensible ceiling or config bounds for stepped, tier, and date configs.
2. **Domain-Separated Blind Index Token Generation (`rewriteEncryptedFilters.ts`)**:
   - Pass `{ field: fieldName, type: 'eq' }` to `computeMultiBlindIndex` and `computeBlindIndex` consistently across all equality and `in` filter rewrites.
3. **Key-Grouped Trigram Query Structure (`rewriteEncryptedFilters.ts`)**:
   - Group multi-KID trigram tokens by `kid` instead of flattening into a single flat array.
   - For multi-key keyrings, output an `$or` (or `OR`) expression across keys so `@>` is applied per key.
4. **Negation Operator De Morgan Transformation / Exact Filtering (`CSearchIndex.ts`)**:
   - For `not`, `nor`, and `nand` compound expressions over searchable encrypted fields, either:
     - Push post-decryption verification into the client filter pipeline before candidate elimination, or
     - Expand server candidates to include all rows whose bucket is NOT in the excluded set.
5. **Compound Dictionary Scalar Encryption (`rewriteEncryptedFilters.ts`)**:
   - Ensure every field in compound dictionaries is inspected and encrypted if configured in `encryptedFields` or `blindIndexFields`, regardless of whether sibling fields are objects or scalars.
6. **Pure Bucket Negation Correction (`rewriteEncryptedFilters.ts`)**:
   - Correct `!=` operator rewrite for pure bucket fields so candidate selection does not eliminate all buckets.

---

## 4. Verification & Testing Criteria

- [ ] Unit tests for `rangeBucketing.ts`: verify `salary >= 82000` without `knownBuckets` returns non-empty matching bucket array for stepped and tier configs.
- [ ] Unit tests for `rewriteEncryptedFilters.ts`: verify equality filter on `email` produces domain-separated tokens matching write-time `computeWriteBlindIndex` tokens with `{ field: 'email', type: 'eq' }`.
- [ ] Verify multi-KID trigram rewrites generate an OR structure across key IDs rather than a single flattened array.
- [ ] Verify compound filter `{ email: 'alice@x.com', status: { eq: 'active' } }` encrypts `email` instead of passing plaintext.
- [ ] Regression test: ensure all existing searchable encryption tests pass via `npm run ai:test`.
- [x] Unit tests for `rangeBucketing.ts`: verify `salary >= 82000` without `knownBuckets` returns non-empty matching bucket array for stepped and tier configs.
- [x] Unit tests for `rewriteEncryptedFilters.ts`: verify equality filter on `email` produces domain-separated tokens matching write-time `computeWriteBlindIndex` tokens with `{ field: 'email', type: 'eq' }`.
- [x] Verify multi-KID trigram rewrites generate an OR structure across key IDs rather than a single flattened array.
- [x] Verify compound filter `{ email: 'alice@x.com', status: { eq: 'active' } }` encrypts `email` instead of passing plaintext.
- [x] Regression test: ensure all existing searchable encryption tests pass via `npm run ai:test`.

