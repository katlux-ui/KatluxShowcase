# [BUG-055] Encrypted Search Verification: Post-Pagination `verifyDecryptedRows` Under-Fills Pages & Missing Verification in `CTreeClientDataProvider` and Showcase API

- **Status**: `[x] CLOSED`
- **Priority**: `P1`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`CFlatClientDataProvider`, `CTreeClientDataProvider`), `@katlux/showcase`
- **Related Files**:
  - `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts`
  - `packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts`
  - `apps/showcase/server/api/encryptedDataList.get.ts`

---

## 1. Problem Statement & Root Cause

While `CSearchIndex.verifyDecryptedRows` was introduced to eliminate trigram false positives (e.g. `"abcxyzbcd"` matching `"abcd"` because it contains trigrams `abc` and `bcd`) and verify short queries (`< 3` characters) or coarse shadow-bucket boundaries after decryption, three defects remain in how providers execute this second-stage verification:

### Issue A: `CFlatClientDataProvider` Runs `verifyDecryptedRows` After Pagination Slicing, Causing Under-Filled/Empty Pages and Wrong `rowCount`
In `CFlatClientDataProvider.ts`:
1. `_computeFilteredAndSorted()` (`L345-365`) runs `filterData(this.allData, this.filter, filterOpts)` over `this.allData` (where encrypted fields are still ciphertext envelopes unless `decryptedCache` is populated for all rows).
   - During stage 1, because `row[key]` is an encrypted envelope (`typeof rawVal !== 'string'`), short queries (`< 3` chars, `CSearchIndex.ts:787, 907`) return `true` for **every encrypted row**, and trigram queries (`>= 3` chars) or shadow-bucket range queries return `true` for all candidate/false-positive rows.
   - `this.rowCount` is set to `this.filteredData.length` (`L359`) — which is the **unverified candidate count** (e.g. `100` for a 2-character query `"al"`, even if only 1 row matches `"alice"`).
2. Next, in `loadPageData()` (`L460-477`), when `this.pageSize > 0`, the provider slices **only the current page** of unverified candidates (`const pageSlice = this._rowMap.slice(startIndex, endIndex)`), decrypts those `pageSize` rows, and runs `this.searchIndex.verifyDecryptedRows(rows, this.filter)` on `pageSlice`!
   - **Consequence 1 (Empty Page 1 on 1–2 char query)**: If 100 rows are in `allData` with `pageSize: 10` and only row #25 is `"alice"`, searching `"al"` passes all 100 rows in stage 1 (`rowCount = 100`), slices rows `0..9` for Page 1, decrypts them, and `verifyDecryptedRows` filters all 10 out — rendering an **empty table (`pageData = []`) on Page 1 while `rowCount` says 100**!
   - **Consequence 2 (Under-filled pages on trigram/bucket false positives)**: If 3 of the 10 candidate rows on Page 1 are trigram false positives (`"abcxyzbcd"`) or coarse bucket boundary false positives (`salary = 76000` in bucket `75000-99999` for `salary >= 82000`), Page 1 renders only **7 rows** instead of `10`, and `rowCount` remains inflated by the false positives across all pages.

### Issue B: `CTreeClientDataProvider` Never Calls `verifyDecryptedRows` at All
In `CTreeClientDataProvider.ts`:
- `updatePageData()` (`L628-680`) filters `this._staticNodes` using `this._activeFilterEvaluator` (where `node.data` fields are still encrypted envelopes).
- `loadPageData()` (`L773-821`) decrypts `targetNodes` and assigns `this.pageData = fullyDecryptedNodes` **without ever calling `this.searchIndex.verifyDecryptedRows(...)`**.
- As a result, in `CTreeClientDataProvider`:
  - Trigram false positives (`"abcxyzbcd"` for query `"abcd"`) are **never** removed even after decryption.
  - Short queries (`< 3` characters, e.g. `"al"`) pass 100% of encrypted nodes in stage 1 and are never verified after decryption, returning the entire unfiltered tree.

### Issue C: Showcase Server Endpoint (`encryptedDataList.get.ts`) Matches All 100 Rows on 1–2 Character Queries
In `apps/showcase/server/api/encryptedDataList.get.ts:233-269`:
- The endpoint runs `searchIndex.createFilterEvaluator` against `allRows` (where `name` and `email` are encrypted envelopes) and never decrypts candidate rows on the server.
- Because `CSearchIndex` allows all encrypted envelopes through as candidates when `normQuery.length < this.minSearchLength` (`CSearchIndex.ts:787, 907`), a 1- or 2-character search (`?search=al`) causes `nameEvaluator(row)` and `emailEvaluator(row)` to return `true` for all 100 rows!

---

## 2. Proposed Solution

1. **Decrypt Candidate Rows Before Pagination Slicing When Stage-2 Verification Is Required in `CFlatClientDataProvider`**:
   - When an active filter targets encrypted fields via `searchIndex` (specifically substring/trigram queries, short queries `< minSearchLength`, or `rangeBuckets`), decrypt the candidate rows returned by stage 1 (`this.filteredData`), run `this.searchIndex.verifyDecryptedRows(...)` to obtain the exact verified `filteredData` and accurate `this.rowCount = verified.length`, and then slice `[startIndex, endIndex]` for `this.pageData`. (For exact-match `==` / `!=` / array `in` blind-index queries where HMAC-SHA256 has zero false positives, lazy per-page decryption of `pageSlice` can remain fast-pathed).
2. **Add Stage-2 Decryption & `verifyDecryptedRows` to `CTreeClientDataProvider`**:
   - In `CTreeClientDataProvider.loadPageData()`, when `this.searchIndex` and an active filter are present, decrypt the candidate matching nodes (using `_decryptedNodeMap`), verify them with `this.searchIndex.verifyDecryptedRow(decryptedNode, this.filter)`, rebuild the visible ancestor/descendant hierarchy from the verified matching nodes, update `this.rowCount`, and paginate.
3. **Fix Short Queries and Trigram False-Positive Verification in `encryptedDataList.get.ts`**:
   - In `apps/showcase/server/api/encryptedDataList.get.ts`, either enforce `minSearchLength` (3 characters) for encrypted trigram search on the server or verify candidate matches against the demo search index / decrypted values before paginating.

---

## 3. Acceptance Criteria

- [x] In `CFlatClientDataProvider` with `pageSize: 10` and 100 encrypted rows where `"alice"` is at index 25, filtering by `{ name: 'al', operator: 'contains' }` returns `"alice"` on Page 1 (`pageData.length === 1`) with `rowCount === 1`.
- [x] In `CFlatClientDataProvider` with trigram false positives (`"abcxyzbcd"` vs `"abcd"`) or `rangeBuckets` boundary candidates, `rowCount` reflects the exact number of verified matches and Page 1 contains a full `pageSize` slice of verified rows.
- [x] In `CTreeClientDataProvider` with encrypted `searchIndex`, trigram false positives (`"abcxyzbcd"` for `"abcd"`) are filtered out and 1–2 character queries (`"al"`) return only matching nodes and their tree hierarchy.
- [x] Unit tests in `CSearchIndex.spec.ts` and provider spec files cover paginated 1–2 char queries, paginated trigram false positives, and `CTreeClientDataProvider` encrypted search.

