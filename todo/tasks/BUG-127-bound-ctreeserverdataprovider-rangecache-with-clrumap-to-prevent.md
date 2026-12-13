# [BUG-127] Bound CTreeServerDataProvider._rangeCache with CLruMap to prevent unbounded cache growth

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.6.0-alpha`
- **Parent Task**: `TASK-250` (This task is a subtask of TASK-250.)
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/DataProvider/CTreeServerDataProvider.ts`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:34:14.358Z
- **Updated**: 2026-12-13

---

## 1. Objective

When `_rangeCache` was bounded in `CFlatServerDataProvider` (`packages/katlux-providers/services/DataProvider/CFlatServerDataProvider.ts:83`, using `CLruMap<number, TRow[]>(50)`), `CTreeServerDataProvider` (`packages/katlux-providers/services/DataProvider/CTreeServerDataProvider.ts:111`) was missed and still declares `private _rangeCache = new Map<number, TRow[]>()`. In long virtual-scroll sessions over large server-side trees, `_rangeCache` grows without bound until the query signature changes or `refresh()` is called.

---

## 2. Scope & Requirements

- `packages/katlux-providers/services/DataProvider/CTreeServerDataProvider.ts` — replace `new Map<number, TRow[]>()` on `_rangeCache` with `new CLruMap<number, TRow[]>(DEFAULT_RANGE_CACHE_MAX_PAGES)` (matching `CFlatServerDataProvider`)
- `packages/katlux-providers/tests/DataProvider/**` — add a unit test verifying LRU eviction bounds on `CTreeServerDataProvider._rangeCache`

---

## 3. Acceptance Criteria

- [ ] `CTreeServerDataProvider._rangeCache` uses `CLruMap<number, TRow[]>` bounded to a finite page cap (matching `CFlatServerDataProvider`'s 50-page cap) instead of an unbounded `Map`
- [ ] Existing `_invalidateRangeCache()` and query-signature cache clearing behavior remain intact
- [ ] Unit test verifies that fetching more than the cap number of range pages evicts the least-recently-used entries in `CTreeServerDataProvider._rangeCache`
- [ ] `npm run ai:test` and `npm run ai:check` pass
