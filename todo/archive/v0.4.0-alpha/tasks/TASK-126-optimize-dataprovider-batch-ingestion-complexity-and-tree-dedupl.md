# [TASK-126] Optimize DataProvider Batch Ingestion Complexity and Tree Deduplication

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Performance / Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-22T23:01:14.514Z
- **Updated**: 2026-11-22
- **Closed At**: 2026-11-22T23:12:01.854Z

---

## 1. Objective

Consolidated from TASK-080 / BUG-106:
- CFlatClientDataProvider._setDataBatched and CTreeClientDataProvider._setDataBatchedTree call await this.loadPageData() on every single batch inside the loop, re-running full filterData(this.allData) and sortData(this.sortList, this.filteredData) on every chunk (1M rows in 1,000-row chunks => ~10^9 operations).
- CTreeClientDataProvider and CAPITreeClientDataProvider call mergeUniqueTreeRows on every batch (rebuilding new Set(existingData.map(...)), cloning allData, and rebuilding _staticNodesCache), and CAPITreeClientDataProvider.ingestAllBatches() calls loadBatch(b) without { skipPageLoad: true }.

---

## 2. Scope & Requirements

- Avoid redundant per-batch loadPageData() / full filter+sort passes during _setDataBatched, _setDataBatchedTree, and background API batch streaming when the active page is already filled.
- Maintain an incremental _knownIds set in tree client providers instead of rebuilding Set + cloning allData on every batch.

---

## 3. Acceptance Criteria

- [x] Avoid redundant per-batch loadPageData() / full filter+sort passes during _setDataBatched and _setDataBatchedTree when the active page is already filled.
- [x] Update CAPITreeClientDataProvider.ingestAllBatches() to pass { skipPageLoad: true } to loadBatch(b) and only refresh the page when needed.
- [x] Maintain an incremental _knownIds set in tree client providers instead of rebuilding new Set(...) and cloning allData in mergeUniqueTreeRows on every batch.
- [x] Verify all existing DataProvider batching and tree tests pass with identical semantics.
