# [TASK-292] Audit null filter rewriting (== null, != null, in/nin with null) in rewriteEncryptedFilters

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Verification`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T11:25:58.329Z
- **Updated**: 2027-01-01
- **Closed At**: 2027-01-01T14:16:46.121Z

---

## 1. Objective

Tests indicate `== null` and `!= null` on blind-indexed fields are rewritten to explicit null equality on the index column instead of an empty `IN []` / `NOT IN []` (earlier behavior returned an empty set for `== null` and all rows for `!= null`). This was confirmed only by reading tests, not the implementation, and the suite was not run for it.

---

## 2. Scope & Requirements

- Read the null-handling branches in `rewriteEncryptedFilters` for flat, direct-descriptor, negated and compound (and/or/nand/nor) filters, including trigram and range-bucket fields.
- Check the write path stores null index values for null plaintext.
- Add tests for any uncovered branch; do not weaken existing tests.
- IMPORTANT: if any usage or behavior changes, the documentation pages, MCP manifests (rebuild the generated data with the manifests build script) and skill files MUST be updated accordingly.

---

## 3. Notes

### Audit Findings & Remediations

1. **`rewriteEncryptedFilters.ts` null handling (flat, direct-descriptor, shorthand, negated, compound)**:
   - Blind-indexed fields (`hasBlindIndex`): `== null`/`== undefined`/`in [null]`/`in Set([null])` rewrite to `{ operator: '==', field: { <col>: null } }`, and `!= null`/`nin [null]` rewrite to `{ operator: '!=', field: { <col>: null } }` (never empty `IN []`/`NIN []`). Mixed arrays/Sets expand to `OR(IN tokens, == null)` and `AND(NIN tokens, != null)`. Direct descriptors (`value`/`val`/`target: null` and omitted value), shorthand (`{ email: null }`, `{ email: { '!=': null } }`, `{ email: { operator: '==', value: null } }`, multi-key shorthand, `{ not: { email: null } }`), dual-indexed (`blindIndex` + `trigrams`) routing to `*_bidx`, and compound `and`/`or`/`nand`/`nor` (plus De Morgan inversion when mixed with approximate trigram/range-bucket siblings) all preserve exact semantics.
   - Range-bucket-only fields (`hasRangeBucket && !hasBlindIndex`): `== null`/`in [null]` -> `<col>_bucket == null`, `!= null`/`nin [null]` -> `<col>_bucket != null` (no domain bounds required); mixed `in [50000, null]` -> `OR(IN buckets, == null)` (or `== null` when no non-null bucket resolves, e.g. `in ['not-a-number', null]`); mixed `nin [50000, null]` / `not(in [50000, null])` -> `!= null`; `nor`/`nand` trigger De Morgan (`isLeafApproximateEncrypted` returns `true` for bucket-only leaves).
   - Trigram-only fields: `== null`/`!= null`/`in [null]`/`nin [null]` throw `ERR_BIDX_UNSUPPORTED_OPERATOR`; `contains null`/`like null` throw `ERR_TRIGRAM_QUERY_TOO_SHORT`; negated `contains null`/`like null` (and `nor`/`nand` wrappers) emit match-all `{ operator: 'and', field: [], active: true }`.
   - **Bug fixed — scalar `in null`/`undefined` & `nin null`/`undefined`**: `isScalarInOrNotIn` previously only excluded `Array`/`Set`, misclassifying scalar `null`/`undefined` as a substring query (throwing `ERR_BIDX_UNSUPPORTED_OPERATOR` on blind-index-only, `ERR_TRIGRAM_QUERY_TOO_SHORT` on trigram fields, and wrongly rewriting to `== null`/`!= null` on range-bucket-only fields). Fixed in `rewriteEncryptedFilters.ts` (both `isLeafApproximateEncrypted` and `rewriteLeaf`) to match `filterLogic.compareIn` / `CSearchIndex` semantics: scalar `in null`/`undefined` -> match-none `{ operator: 'nand', field: [], active: true }`; scalar `nin null`/`undefined` -> match-all `{ operator: 'and', field: [], active: true }` (and negated equivalents).
   - **Documented caveats (not altered)**:
     - Non-null `!=`/`nin` emits `NotIn` on `*_bidx` without `OR *_bidx IS NULL`; in SQL three-valued logic `NULL NOT IN (...)` evaluates to `UNKNOWN` unless backend query builders preserve `NULL` rows.
     - `in ['', null]` yields `tokenCandidates.length === 0`, so it emits `*_bidx == null` (would miss rows storing `''` separately from `NULL`).

2. **Write-path null storage**:
   - **Bug fixed — `reencryptField.ts` (`updateFieldBlindIndexes`)**: Previously wrote `''` (empty string) to `*_bidx` when an encrypted envelope decrypted to JSON `null`/`undefined` (because `CKeyManager.computeWriteBlindIndex(null, ...)` returns `''`). Updated `updateFieldBlindIndexes` to write `null` for `plainVal === null || plainVal === undefined` while keeping `''` as `''` and keeping `CKeyManager.computeWriteBlindIndex`'s `Promise<string>` contract unchanged (`multi-kid-blind-index.spec.ts` asserts `''`).
   - **Bug fixed — `CSearchIndex.ts` (`indexRow`)**: Guarded `if (precomputedBucket !== undefined && precomputedBucket !== null)` so rows with `null` in both `${field}_bucket` and `${field}_bkt` do not index the literal string `"null"` as a bucket key.
   - Verified `AEncryptionProvider.encryptField(null)` passes `null` through unencrypted, `CSearchIndex.indexRow` skips `null` plaintext (Stage-2 handles it), and `computeRangeBucketUnchecked(null, cfg)` returns `undefined` across `stepped`, `date`, and `tier` configs (direct writers must store SQL `NULL`).

3. **Docs, MCP manifests & skills synced**:
   - Updated `.agents/skills/katlux-providers/providers/encryption-searchable.md` (nullable `email_bidx`, full null-filter and write-path semantics) and `.agents/skills/katlux-providers/providers/encryption-field-level.md` (nullable `name_bidx`/`email_bidx`).
   - Updated `packages/katlux-mcp-helper/src/data/encryption.manifest.json` (`computeWriteBlindIndex`, `persistenceSearch` schema & compound/null query rewriting) and ran `npm --workspace=@katlux/mcp-helper run build:manifests`.
   - Updated `apps/showcase/pages/providers/encryption/blind-index-search.vue` with a concise null-filter and write-path semantics bullet.

4. **Verification**:
   - Added tests in `packages/katlux-providers/tests/EncryptionProvider/encrypted-search-edge-cases.spec.ts` covering direct-descriptor/shorthand/Set/dual-indexed/compound/negated null filters, trigram-only errors & match-all negation, scalar `in`/`nin` with `null`/`undefined` across all index types, `reencryptBatch` null vs `''` vs non-null envelope writes (plus `encryptField(null)` passthrough), `CSearchIndex` null precomputed bucket guard, and `computeRangeBucketUnchecked(null, ...)`.
   - `npm --workspace=@katlux/mcp-helper run build:manifests`: passed (all 8 manifests generated).
   - `npm run ai:check`: passed across all 13 monorepo targets (0 errors).
   - `npm run ai:test` (full unfiltered): `543 passed (543) | 4045 passed (4045)`.

---

## 4. Acceptance Criteria

- [x] Implementation audited and findings recorded in the task notes.
- [x] Tests cover null handling for blind-index, trigram and range-bucket fields, including negation and compound filters.
- [x] Rows with a null plaintext store a null index value on write.
- [x] If usage or behavior changes: showcase docs, MCP manifests (rebuilt) and skill files are updated.
