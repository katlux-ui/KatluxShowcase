# [BUG-065] `AEncryptedClientProvider` Decrypted Row Cache (`_decryptedCache`) Never Invalidated on `update()`, `delete()`, `refresh()`, `setEncryption()`, or `allData` Replacement

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (Critical)`
- **Package**: `@katlux/providers`
- **Created**: `2026-11-11`
- **Related Files**:
  - `packages/katlux-providers/services/DataProvider/AEncryptedClientProvider.ts` (`L19`, `L39-L71`, `L180-L196`)
  - `packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider.ts` (`L46-L99`, `L880-L950`)
  - `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts`
  - `packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts`
  - `packages/katlux-providers/services/DataProvider/CAPITreeClientDataProvider.ts`

---

## 1. Summary & Context

When `decryptedCache: true` is enabled on encrypted client data providers, `AEncryptedClientProvider` caches decrypted plaintext rows in two structures:
- `protected _decryptedRefCache: WeakMap<object, TRow>` (keyed by encrypted row object reference)
- `protected _decryptedCache: Map<string | number, TRow>` (keyed by row ID: `row[this.idKey] ?? row.id`)

In `getDecryptedRow(rowOrId)` (`AEncryptedClientProvider.ts:39-54`):
```typescript
if (typeof rowOrId === 'object') {
	const ref = this._decryptedRefCache.get(rowOrId)
	if (ref) return ref
	const id = (rowOrId as any)[this.idKey] ?? (rowOrId as any).id
	if (id !== undefined && id !== null && this._decryptedCache.has(id)) {
		return this._decryptedCache.get(id)
	}
	return undefined
}
```

Currently, `clearDecryptedCache()` is **only** called inside `clearEncryption()` (`L195`). It is never invalidated during normal provider lifecycle mutations:

1. **Stale Data After `update()`**:
   - When `update(item)` runs (`CAPIFlatClientDataProvider.ts:896-912`, `CFlatClientDataProvider.ts`, etc.), a new encrypted row object is created and assigned to `this.allData[index] = encryptedUpdated`.
   - When rendering, filtering, or sorting subsequently calls `getDecryptedRow(this.allData[index])`, the new object reference misses `_decryptedRefCache`, falls back to `this._decryptedCache.get(id)`, and returns the **old pre-update plaintext row**!
2. **Plaintext Retained in Memory After `delete()`**:
   - When `delete(items)` removes rows from `allData`, their decrypted plaintext objects remain indefinitely in `this._decryptedCache`.
3. **Stale Data After `refresh()`, `load()`, or `allData` Assignment**:
   - Re-fetching data from the server or replacing `allData` produces new row objects with the same IDs, but `_decryptedCache` continues serving the old cached plaintext.
4. **Key Rotation (`setEncryption()`)**:
   - Calling `setEncryption()` (`L180-L187`) swaps the encryption configuration and re-initializes the search index, but does not call `this.clearDecryptedCache()`.

---

## 2. Proposed Fix

1. **Add Targeted Eviction Helper on `AEncryptedClientProvider`**:
   - Add `evictDecryptedRow(rowOrId: any): void` to remove the entry from `_decryptedCache` (by ID) and `_decryptedRefCache` (if object).
2. **Invalidate on Mutations (`update` / `delete`)**:
   - In `CFlatClientDataProvider`, `CAPIFlatClientDataProvider`, `CTreeClientDataProvider`, and `CAPITreeClientDataProvider`:
     - On `update()`: evict the old row/ID from `_decryptedCache` (and if `decryptedCache: true`, optionally cache the newly updated plaintext row).
     - On `delete()`: evict all deleted row IDs from `_decryptedCache`.
3. **Clear Cache on Dataset Replacement & Key Rotation**:
   - Call `this.clearDecryptedCache()` inside `setEncryption()` (`AEncryptedClientProvider.ts:180`), `refresh()`, and when `allData` is reassigned.

---

## 3. Acceptance Criteria

- [x] Updating a row on a provider with `decryptedCache: true` immediately reflects the new updated field values in `getPageData()`, `getDecryptedRow()`, filtering, and sorting.
- [x] Deleting a row on a provider with `decryptedCache: true` removes its plaintext entry from `_decryptedCache` (`getDecryptedRow(deletedId)` returns `undefined`).
- [x] Calling `refresh()`, replacing `allData`, or calling `setEncryption()` clears `_decryptedCache`.
- [x] Unit tests cover `update()`, `delete()`, `refresh()`, and `setEncryption()` cache invalidation with `decryptedCache: true`.

