# [TASK-127] Add Bounded LRU Cache/Batch Eviction and Non-Blocking onDemandFilterPolicy

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Performance / Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-22T23:01:16.258Z

---

## 1. Objective

Consolidated from TASK-080 / BUG-106:
- allData, loadedBatches, _decryptedCache (AEncryptedClientProvider.ts:19), and _decryptedNodeMap (CTreeClientDataProvider.ts:40) have no bounded LRU eviction policy.
- Default onDemandFilterPolicy = 'ingestAll' (paginationBatchHelpers.ts:70-86) synchronously blocks setFilter / setSortList / loadPageData until all batches download sequentially.

---

## 2. Scope & Requirements

- Add bounded LRU eviction for _decryptedCache / _decryptedNodeMap and optional on-demand batch window eviction (maxCachedBatches).
- Make onDemandFilterPolicy: 'ingestAll' apply to loaded rows immediately while streaming remaining batches asynchronously in the background.

---

## 3. Acceptance Criteria

- [ ] Add bounded LRU eviction for _decryptedCache (AEncryptedClientProvider.ts) and _decryptedNodeMap (CTreeClientDataProvider.ts).
- [ ] Add optional on-demand batch window eviction (maxCachedBatches) for loadedBatches / allData.
- [ ] Update onDemandFilterPolicy: 'ingestAll' (paginationBatchHelpers.ts) to apply to loaded rows immediately while streaming remaining batches asynchronously in the background.
- [ ] Verify all existing DataProvider caching, pagination, and on-demand filter/sort tests pass.
