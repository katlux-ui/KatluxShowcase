# [BUG-101] API Client Provider decryptedCache Poisoned with Ciphertext by isDataEncrypted Array Check, Evaluating Ciphertext on Unvisited Rows

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers (packages/katlux-providers/services/DataProvider/**)
- **Type**: `Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

In `CAPIFlatClientDataProvider` (and `CFlatClientDataProvider` / `CTreeClientDataProvider` / `CAPITreeClientDataProvider`), filtering with `decryptedCache: true` on field-encrypted API data evaluates ciphertext for unvisited rows and suppresses the uncached-row warning due to a chain of defects:

1. **`isDataEncrypted` fails on arrays of field-encrypted rows (`encryptionHelpers.ts:41-45`)**:
   When `data` is an array (`Array.isArray(data)`), `isDataEncrypted(undefined, rows)` checks `first.__encrypted === true || CWebCryptoEncryptionProvider.isEncrypted(first)` instead of recursively calling `isDataEncrypted(provider, first)`. For field-encrypted rows `[{ id: 1, name: { __encrypted: true, ciphertext: '...', iv: '...' } }]`, `first.__encrypted` is `undefined`, so `isDataEncrypted` returns **`false`**.
2. **`prepareIncomingEncryptedRows` poisons `_decryptedCache` with ciphertext (`encryptionBatchHelpers.ts:59, 80-94`)**:
   Because `CAPIFlatClientDataProvider._shouldSkipDecryption()` is `true` when `encryption.fields` is non-empty (`CAPIFlatClientDataProvider.ts:120`), `RequestProvider` passes field-encrypted rows from the server to `_processIncomingRows` -> `prepareIncomingEncryptedRows`. When `encryption.preEncrypted` is not explicitly set, `isDataEncrypted(undefined, rows)` returns `false`, so `prepareIncomingEncryptedRows` mistakes the field-encrypted rows for **plaintext**, calls `host.encryptRows(rows)` (which skips already-encrypted fields), and at line 90 executes `host.cacheDecryptedRow(encryptedRows[i], rows[i])` — caching the **ciphertext row** into `_decryptedCache` as if it were decrypted!
3. **Filter evaluates ciphertext & warning is suppressed (`CFlatClientDataProvider.ts:372-384, 469, 533`)**:
   Because `this.getDecryptedRow(row)` returns the poisoned ciphertext object (`dec !== undefined`), `_executeLoadPageData` (`L469`) sees `uncached.length === 0` and skips `populateDecryptedCache`; and `_createDecryptedCacheFilterEvaluator` (`L373-375`) takes `if (dec !== undefined) return evaluateFilter(filter, dec)` — evaluating `evaluateFilter` against the ciphertext envelope and bypassing the warning at L379! Only rows whose cache entry was later overwritten by page-level decryption match.

---

## 2. Scope & Requirements

1. Fix `isDataEncrypted` in `encryptionHelpers.ts` to recursively inspect array elements (`isDataEncrypted(provider, first)`) across non-empty/sparse arrays.
2. Harden `cacheDecryptedRow` / `getDecryptedRow` / `prepareIncomingEncryptedRows` so an object still containing encrypted field payloads for configured encrypted fields is never stored or returned as a valid decrypted cache entry.

---

## 3. Acceptance Criteria

- [x] Fix `isDataEncrypted(provider, data)` in `packages/katlux-providers/services/DataProvider/encryptionHelpers.ts:41-45` so that when `data` is an array, it checks the first defined element with `isDataEncrypted(provider, first)` (detecting both whole-row envelopes and field-level encrypted objects `{ id: 1, name: { __encrypted: true, ... } }`).
- [x] Ensure `prepareIncomingEncryptedRows` (`encryptionBatchHelpers.ts:59-94`) never caches rows containing encrypted field envelopes (`__encrypted: true`) as plaintext in `_decryptedCache` or `_decryptedNodeMap`, and never passes already-encrypted field envelopes as plaintext into `encryptRows` / `CSearchIndex.indexRow`.
- [x] Pass `populateCache: true` (and `decryptedNodeMap: this._decryptedNodeMap` for tree providers) to `prepareIncomingEncryptedRows` in `CAPIFlatClientDataProvider._tryHydrateFromSsr` (`CAPIFlatClientDataProvider.ts:338`) and `CAPITreeClientDataProvider._tryHydrateTreeFromSsr` (`CAPITreeClientDataProvider.ts:168`).
- [x] In `CSearchIndex._getRowFieldValue` (`CSearchIndex.ts:344-377`), never return a raw encrypted envelope `{ __encrypted: true, ... }` when `_decryptedRowResolver(row)` returns `undefined`; and in `hasUnindexedEncryptedFilter` (`paginationBatchHelpers.ts:129-158`), return `true` whenever a filter on an encrypted field cannot be satisfied purely by the index without plaintext inspection (e.g. substring queries shorter than `minSearchLength`, regex/unsupported operators, or non-range operators on a field that only has `rangeBuckets`).
- [x] In `CTreeClientDataProvider._executeLoadPageData` (`CTreeClientDataProvider.ts:378-383`), ensure `this._decryptAndCacheTreeNodes` is used (or `_decryptedNodeMap` is populated and `_filteredNodesCache` is invalidated) when populating `decryptedCache` for unindexed encrypted filters.
- [x] Add unit tests verifying that `CAPIFlatClientDataProvider` and `CAPITreeClientDataProvider` with `{ enabled: true, key, fields: ['name'], decryptedCache: true }` (without explicit `preEncrypted: true`) match rows on unvisited pages when filtering, and emit a warning rather than evaluating ciphertext if decrypted cache entries are unavailable.
