# BUG-072: Server Data Providers: Missing Search Filter Rewriter (`rewriteEncryptedFilters`), Erroneous `hasMore` on Final Page, and Tree Provider `loadMore` Page Mutations

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P0` (Security Leakage & Pagination Integrity Defect) |
| **Package** | `@katlux/providers` |
| **Subsystem** | Server Data Providers (`CAPIFlatServerDataProvider`, `CFlatServerDataProvider`, `ADataProvider`) |
| **Affected Files** | `packages/katlux-providers/services/DataProvider/CAPIFlatServerDataProvider.ts`<br>`packages/katlux-providers/services/DataProvider/CFlatServerDataProvider.ts`<br>`packages/katlux-providers/services/DataProvider/ADataProvider.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

Audit of server data providers revealed three major security and pagination correctness issues:

1. **Server Data Providers Send Encrypted Filters as Plaintext (`CAPIFlatServerDataProvider.ts:109-114`)**:
   - In `CAPIFlatServerDataProvider.ts`:
     ```typescript
     if (filter && filter.active) {
         queryParams.filter = filter
     }
     ```
   - `rewriteEncryptedFilters` is never invoked in `CAPIFlatServerDataProvider`!
   - When an application configures encrypted/searchable fields and applies a search filter (e.g. searching for a confidential SSN or email), the raw plaintext filter object is serialized directly into HTTP query parameters and sent in the clear across the network!
2. **`hasMore` Erroneously Returns `true` on Final Page in Paginated Mode (`CFlatServerDataProvider.ts:204-210`)**:
   - In `CFlatServerDataProvider.ts`:
     ```typescript
     override get hasMore(): boolean {
         if (this._rowCount <= 0) return false
         if (this._allData.length > 0) {
             return this._allData.length < this._rowCount
         }
         return (this._currentPage * this._pageSize) < this._rowCount
     }
     ```
   - In standard paginated mode, `_allData` is not accumulating; it only holds the records of the current page.
   - For example, if `_rowCount = 25` and `_pageSize = 10`: on page 3 (the final page), `_allData.length = 5`.
   - The condition `this._allData.length < this._rowCount` (`5 < 25`) evaluates to `true`!
   - As a result, `hasMore` is `true` on the last page in paginated mode, breaking infinite scrollers and pagination controls.
3. **`loadMore()` Mutates `_currentPage` Across Tree Providers & Infinite Scrollers (`ADataProvider.ts:134-142`, `CFlatServerDataProvider.ts:217-218`)**:
   - In `ADataProvider.ts`:
     ```typescript
     async loadMore(): Promise<void> {
         await this.nextPage()
     }
     ```
     `nextPage()` mutates `this._currentPage`. Tree providers inheriting from `ADataProvider` mutate their active page state during background expansion.
   - If a filter change occurs while a `loadMore()` request is in flight, the request completes using the new filter but with the N-th page offset of the old filter.
   - Rows without an explicit `id` key duplicate endlessly on accumulation (`id === undefined || !existingIds.has(id)`).

---

## 2. Root Cause Analysis

### 2.1. Omission of `rewriteEncryptedFilters` in Server Provider
`CAPIFlatServerDataProvider` neglected to call `rewriteEncryptedFilters` before attaching `queryParams.filter`.

### 2.2. Flawed `hasMore` Condition
`_allData.length < _rowCount` is only valid when `_isAccumulating` is true (infinite scroll mode). In standard paginated mode, the check must strictly be `(this._currentPage * this._pageSize) < this._rowCount`.

### 2.3. Page Mutation Side Effect in `loadMore`
`loadMore` should accumulate data chunks without mutating `currentPage` in components that rely on `currentPage` to represent the user's active page.

---

## 3. Implementation Requirements

1. **Integrate `rewriteEncryptedFilters` into Server Providers (`CAPIFlatServerDataProvider.ts`)**:
   - If `this.encryption?.enabled` and searchable encryption is configured, call `rewriteEncryptedFilters(filter, ...)` before serializing `filter` into query params.
2. **Correct `hasMore` Calculation (`CFlatServerDataProvider.ts`)**:
   - Only check `this._allData.length < this._rowCount` when `this._isAccumulating` is true.
   - In paginated mode, return `(this._currentPage * this._pageSize) < this._rowCount`.
3. **Decouple `loadMore` from `_currentPage`**:
   - Ensure `loadMore` does not mutate `_currentPage` in non-accumulating modes or tree providers.
   - Guard against duplicate rows without ID by assigning fallback composite keys based on index and field content.

---

## 4. Verification & Testing Criteria

- [x] Security test: Set up encrypted field `ssn` with searchable encryption; apply filter `{ ssn: '123-45-6789' }`. Verify HTTP query parameters contain blind index tokens and no plaintext SSN.
- [x] Test `hasMore`: Given 25 total records and page size 10, navigate to page 3. Verify `hasMore` is `false`.
- [x] Test tree provider: Verify expanding nodes or calling `loadMore` does not alter `currentPage`.
- [ ] Run full test suite: `npm run ai:test` (`packages/katlux-providers` passed 88/88 files, 1102/1102 tests; `npm run ai:check` passed with 0 errors across all 4 targets; full `npm run ai:test` had 1 unrelated pre-existing failure in `tests/toolkit/KDatatable.virtual.test.ts:833`).

