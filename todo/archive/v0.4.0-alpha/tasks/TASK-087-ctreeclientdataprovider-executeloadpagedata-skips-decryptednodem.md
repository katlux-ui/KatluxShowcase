# [TASK-087] CTreeClientDataProvider _executeLoadPageData Skips _decryptedNodeMap and _filteredNodesCache Invalidation

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers (packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

In `CTreeClientDataProvider._executeLoadPageData` (`CTreeClientDataProvider.ts:378-383`), populating `decryptedCache` for unindexed encrypted filters does not populate `_decryptedNodeMap` or invalidate `_filteredNodesCache`.

---

## 2. Scope & Requirements

Update `CTreeClientDataProvider._executeLoadPageData` to use `_decryptAndCacheTreeNodes` (or populate `_decryptedNodeMap` and clear `_filteredNodesCache`).

---

## 3. Acceptance Criteria

- [x] In `CTreeClientDataProvider._executeLoadPageData` (`CTreeClientDataProvider.ts:378-383`), use `this._decryptAndCacheTreeNodes` (or populate `_decryptedNodeMap` and invalidate `_filteredNodesCache`) when populating `decryptedCache` for unindexed encrypted filters.
- [x] Add unit tests verifying `CTreeClientDataProvider` updates `_decryptedNodeMap` and invalidates `_filteredNodesCache` during `_executeLoadPageData` with `decryptedCache: true`.
