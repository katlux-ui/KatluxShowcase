# [TASK-086] SSR Hydration Omits populateCache in API Client Data Providers

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers (packages/katlux-providers/services/DataProvider/**)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

`CAPIFlatClientDataProvider._tryHydrateFromSsr` (`CAPIFlatClientDataProvider.ts:338`) and `CAPITreeClientDataProvider._tryHydrateTreeFromSsr` (`CAPITreeClientDataProvider.ts:168`) omit `populateCache: true` (and `decryptedNodeMap` for tree providers) when calling `prepareIncomingEncryptedRows`, leaving decrypted caches unpopulated after SSR hydration.

---

## 2. Scope & Requirements

Update `_tryHydrateFromSsr` and `_tryHydrateTreeFromSsr` to pass `populateCache: true` (and `decryptedNodeMap: this._decryptedNodeMap` for tree providers) to `prepareIncomingEncryptedRows`.

---

## 3. Acceptance Criteria

- [x] Pass `populateCache: true` to `prepareIncomingEncryptedRows` in `CAPIFlatClientDataProvider._tryHydrateFromSsr` (`CAPIFlatClientDataProvider.ts:338`).
- [x] Pass `populateCache: true` and `decryptedNodeMap: this._decryptedNodeMap` to `prepareIncomingEncryptedRows` in `CAPITreeClientDataProvider._tryHydrateTreeFromSsr` (`CAPITreeClientDataProvider.ts:168`).
- [x] Add unit tests verifying SSR-hydrated API flat/tree client providers populate decrypted caches when `decryptedCache: true` is enabled.
