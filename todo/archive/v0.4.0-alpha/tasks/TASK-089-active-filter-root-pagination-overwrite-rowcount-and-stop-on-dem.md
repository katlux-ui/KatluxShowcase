# [TASK-089] Active filter & root pagination overwrite rowCount and stop on-demand/tree batch loading

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Active filter or root pagination overwrites `rowCount` and stops on-demand batch loading or tree background streaming:
- `CFlatClientDataProvider.ts:604-605, 611`: `loadBatch()` and `ensureRangeLoaded()` pass `this.rowCount` (overwritten by `filteredData.length` under active filters) instead of `this._expectedRowCount ?? this.rowCount`.
- `CAPIFlatClientDataProvider.ts:710`: `loadBatch()` emits `rowCount: this.rowCount` (filtered count) in `onBatchLoaded`.
- `CTreeClientDataProvider.ts:191` & `CAPITreeClientDataProvider.ts:168-175, 255`: `_setDataBatchedTree` and `_tryHydrateTreeFromSsr` do not assign `this._expectedRowCount`, and `_fetchBatchedTree` (`L255`) checks `this.allData.length < this.rowCount` after `loadPageData()` has already set `this.rowCount` to batch 1's filtered or root-node count.

---

## 2. Scope & Requirements

- Use `this._expectedRowCount ?? this.rowCount` in `CFlatClientDataProvider.ensureRangeLoaded`/`loadBatch` (`L604-605, 611`), `CAPIFlatClientDataProvider.loadBatch` (`L710`), `CTreeClientDataProvider._setDataBatchedTree` (`L191`), and `CAPITreeClientDataProvider._tryHydrateTreeFromSsr`/`_fetchBatchedTree` (`L168-175, 255`).

---

## 3. Acceptance Criteria

- [x] CFlatClientDataProvider.ensureRangeLoaded() and loadBatch() use this._expectedRowCount ?? this.rowCount instead of this.rowCount.
- [x] CAPIFlatClientDataProvider.loadBatch() emits this._expectedRowCount ?? this.rowCount in onBatchLoaded instead of filtered this.rowCount.
- [x] CTreeClientDataProvider._setDataBatchedTree() and CAPITreeClientDataProvider._tryHydrateTreeFromSsr() assign this._expectedRowCount.
- [x] CAPITreeClientDataProvider._fetchBatchedTree() checks against this._expectedRowCount ?? this.rowCount instead of this.rowCount.
- [x] Add unit tests covering active-filter and root-pagination batch streaming / on-demand loading for flat and tree client providers.
