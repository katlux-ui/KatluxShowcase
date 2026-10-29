# [BUG-035] API Client Provider Ciphertext Retention in allData & Double-Decryption Elimination

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (Critical / Functional)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CAPIFlatClientDataProvider.ts`, `CAPITreeClientDataProvider.ts`
- **Related Files**: `packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider.ts`, `packages/katlux-providers/services/DataProvider/CAPITreeClientDataProvider.ts`, `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts`
- **Assignee**: Antigravity

---

## Description & Architectural Rule

**Architectural Rule**:
When encryption is enabled on a client data provider (`isEncryptionEnabled === true`), **`allData` must hold ONLY encrypted data (ciphertext envelopes)** at all times in memory.
- Plaintext must NEVER be stored in `allData`.
- Decryption must occur **strictly on demand** on the active viewport slice (`pageData`) inside `CFlatClientDataProvider.loadPageData()` / `CTreeClientDataProvider.loadPageData()`.

**Root Cause Analysis**:
1. **Redundant Double Decryption**:
   `CAPIFlatClientDataProvider` and `CAPITreeClientDataProvider` had duplicate `override async loadPageData()` methods that called `await super.loadPageData()`, and then called `decryptPageRows(this.pageData, ...)` a second time. Because `super.loadPageData()` already sliced `allData` and decrypted into `this.pageData`, the override was attempting to decrypt plaintext. In strict mode (`strict: true`), this threw a `Strict decryption violation`.
2. **Plaintext Leakage into `allData`**:
   - `shouldSkipDecryption` was only set if `lazy` was true or `fields` was specified. For other encryption configurations, `RequestProvider` decrypted the payload and `onDataReceived` dumped plaintext into `allData`.
   - In SSR hydration, `CAPIFlatClientDataProvider` and `CAPITreeClientDataProvider` explicitly decrypted SSR data before assigning `this.allData = normalized.rows`.
   - `loadMore()` called `registerRequest` without `skipDecryption`, causing `RequestProvider` to decrypt subsequent pages and append plaintext into `allData`.
   - `create()` appended the unencrypted item directly into `allData`, unlike `update()` which properly encrypted it.

---

## Acceptance Criteria

1. **`allData` Ciphertext Invariant**:
   - When encryption is enabled on `CAPIFlatClientDataProvider` or `CAPITreeClientDataProvider`, `allData` must only contain encrypted envelopes.
   - All API requests (`refreshData`, `_fetchBatched`, `loadMore`) must specify `skipDecryption: true` when `isEncryptionEnabled` is true so that `RequestProvider` keeps payload fields/records encrypted.
   - If incoming API rows are unencrypted plaintext, they must be encrypted before being placed into `allData` (symmetrical with `_setDataEncrypted`).
   - SSR hydration must never decrypt records into `allData`.
   - Mutation `create()` must encrypt the created item before appending it to `allData`.
2. **Eliminate Redundant Double Decryption**:
   - Remove the redundant `override async loadPageData()` from `CAPIFlatClientDataProvider` and `CAPITreeClientDataProvider`. The base class `loadPageData()` correctly slices encrypted rows from `allData` and decrypts only the active page into `pageData`.
3. **Automated Unit Tests**:
   - Add unit tests verifying `allData` retains ciphertext envelopes under strict mode and standard mode.
   - Verify pagination, loadMore, sorting, filtering, and re-rendering work cleanly in strict mode without strict decryption violations.
   - Verify all existing provider tests pass via `npm run ai:test`.
