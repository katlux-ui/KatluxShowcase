# [TASK-091] Active filter / root pagination overwrites rowCount and stops on-demand/tree batch loading

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers (packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts, CAPIFlatClientDataProvider.ts, CTreeClientDataProvider.ts, CAPITreeClientDataProvider.ts)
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

- Update `CFlatClientDataProvider.ts:604-605, 611` to pass `this._expectedRowCount ?? this.rowCount`.
- Update `CAPIFlatClientDataProvider.ts:710` to emit `this._expectedRowCount ?? this.rowCount` in `onBatchLoaded`.
- Update `CTreeClientDataProvider.ts:191` and `CAPITreeClientDataProvider.ts:168-175, 255` to set and use `this._expectedRowCount`.

---

## 3. Acceptance Criteria

- [x] Use `this._expectedRowCount ?? this.rowCount` in `CFlatClientDataProvider.loadBatch()` and `ensureRangeLoaded()` (`L604-605, 611`) instead of `this.rowCount`.
- [x] Emit `this._expectedRowCount ?? this.rowCount` in `CAPIFlatClientDataProvider.loadBatch()` (`L710`) `onBatchLoaded` event.
- [x] Assign `this._expectedRowCount` in `CTreeClientDataProvider._setDataBatchedTree` (`L191`) and `CAPITreeClientDataProvider._tryHydrateTreeFromSsr` (`L168-175`).
- [x] Check `this.allData.length < (this._expectedRowCount ?? this.rowCount)` in `CAPITreeClientDataProvider._fetchBatchedTree` (`L255`) so root-node or filtered `rowCount` does not stop background streaming.
