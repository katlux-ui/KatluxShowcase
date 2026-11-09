# [BUG-058] Client Data Provider Encrypted Sorting, `decryptedCache` Consumption, and Unpaged `_rowMap` Invariant

- **Status**: `[x] CLOSED`
- **Priority**: `P1`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`CFlatClientDataProvider`, `CTreeClientDataProvider`, `AEncryptedClientProvider`, `ADataProvider`)
- **Related Files**:
  - `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts`
  - `packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts`
  - `packages/katlux-providers/services/DataProvider/AEncryptedClientProvider.ts`
  - `packages/katlux-providers/services/DataProvider/ADataProvider.ts`

---

## 1. Summary & Context

Three closely related issues remain in the client-side encrypted data providers (`CFlatClientDataProvider` and `CTreeClientDataProvider`) after commits `d4d88f9` and `11ba323`:

1. **Encrypted sorting is still a no-op even when `decryptedCache: true` is enabled**:
   - Commit `d4d88f9` added `IProviderEncryptionOptions.decryptedCache` and updated `useSortLogic().sortData(sortList, data, resolveValue?)` (`packages/katlux-providers/services/DataProvider/sortLogic.ts:16-44`) to skip comparing raw ciphertext envelopes (`__encrypted: true`).
   - However, neither [`CFlatClientDataProvider._computeFilteredAndSorted`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts#L361-L363) nor [`CTreeClientDataProvider.applyFilterAndSort`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts#L472-L473) passes a `resolveValue` callback to `sortData` that reads from `this.getDecryptedRow(row)`. As a result, sorting on an encrypted field logs a warning and leaves row order unchanged even when `decryptedCache: true` is configured and decrypted values are available in memory.
2. **`CFlatClientDataProvider.loadPageData()` ignores `decryptedCache` on read (`BUG-043` was only closed via docs in `11ba323`)**:
   - In [`CFlatClientDataProvider.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts#L463-L471), `loadPageData()` always executes `const rawDecrypted = await this.decryptRows(pageSlice)` on every page change, `updateMap`, or notification cycle, and only writes to `this.cacheDecryptedRow(pageSlice[i], verified[i])` afterwards without checking `this.getDecryptedRow(row)` first.
   - By contrast, [`CTreeClientDataProvider.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts#L781) filters `nodesToDecrypt = targetNodes.filter(node => !this._decryptedNodeMap.has(node.id))` so each node is decrypted at most once.
3. **Unpaged mode (`pageSize <= 0`) in `CFlatClientDataProvider` overwrites `_rowMap` with plaintext and crashes on subsequent `loadPageData()` in `strict: true` mode**:
   - In [`CFlatClientDataProvider.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts#L443-L458), when `pageSize <= 0`, `this._rowMap = verified` overwrites `this._rowMap` with decrypted plaintext rows (whereas when `pageSize > 0`, `this._rowMap` holds encrypted ciphertext rows from `this.filteredData`).
   - Furthermore, if `loadPageData()` is called a second time when `pageSize <= 0` while `_filterDirty` and `_sortDirty` are `false` (so `_computeFilteredAndSorted()` returns early at `L346`), `this.decryptRows(this._rowMap)` runs on the already-decrypted plaintext rows in `this._rowMap`. When `encryption.strict: true` is enabled, `decryptPageRows` throws a strict decryption violation because `this._rowMap` no longer contains ciphertext envelopes.

## 2. Affected Files

- `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts` (`_computeFilteredAndSorted` around `L345-395`, `loadPageData` around `L435-485`)
- `packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts` (`applyFilterAndSort` around `L455-485`)
- `packages/katlux-providers/services/DataProvider/AEncryptedClientProvider.ts` (`getDecryptedRow`, `cacheDecryptedRow`, `_guardEncryptedSorting`)

## 3. Acceptance Criteria

- [x] In `CFlatClientDataProvider`, keep `this._rowMap` holding the same representation across both `pageSize <= 0` and `pageSize > 0` (or keep ciphertext in `this.filteredData` as the source of truth for decryption and expose decrypted rows via `pageData` / `_decryptedRowCache`), ensuring repeated `loadPageData()` calls in `pageSize <= 0` + `strict: true` mode never attempt to re-decrypt already-decrypted rows.
- [x] In `CFlatClientDataProvider.loadPageData()`, consult `this.getDecryptedRow(row)` before invoking `this.decryptRows(...)` when `decryptedCache` is enabled (matching `CTreeClientDataProvider`'s per-row memoization) so page switches and state notifications do not re-run PBKDF2/AES-GCM on already-decrypted rows.
- [x] In `CFlatClientDataProvider._computeFilteredAndSorted()` and `CTreeClientDataProvider.applyFilterAndSort()`, pass a `resolveValue: (row, field) => this.getDecryptedRow(row)?.[field] ?? row?.[field]` resolver to `sortData` when `decryptedCache: true` is active, and populate the decrypted cache prior to sorting when an encrypted sort field is requested with `decryptedCache: true`.
- [x] Add unit tests covering:
  1. Repeated `loadPageData()` calls with `pageSize: 0` and `encryption: { enabled: true, strict: true, fields: [...] }`.
  2. Memoized page decryption in `CFlatClientDataProvider` verifying `cipherProvider.decrypt` is not re-invoked when navigating back to an already-decrypted page with `decryptedCache: true`.
  3. Sorting on an encrypted field when `decryptedCache: true` is enabled in both `CFlatClientDataProvider` and `CTreeClientDataProvider`.

