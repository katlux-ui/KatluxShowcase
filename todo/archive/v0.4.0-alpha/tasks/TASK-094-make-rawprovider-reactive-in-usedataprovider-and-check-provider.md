# [TASK-094] Make rawProvider reactive in useDataProvider and check provider identity in useVirtualDataset

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/toolkit
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

`useDataProvider.ts` exposes `get rawProvider() { return activeProvider }` where `activeProvider` is a non-reactive plain `let`, making `watch(() => dpBridge.rawProvider, () => invalidateCache())` in `useVirtualDataset.ts` dead code. Swapping to a different provider with overlapping row IDs can leave stale entries in `deliveredRowsCache` and `deliveredIndexCache`.

---

## 2. Scope & Requirements

Make `rawProvider` reactive in `useDataProvider.ts`, include provider instance identity in `IVirtualProviderSnapshot` / `classifyVirtualStateChange` in `cacheStateHelpers.ts` / `useVirtualDataset.ts`, and add unit tests for overlapping-ID provider swaps.

---

## 3. Acceptance Criteria

- [x] Make rawProvider reactive in useDataProvider.ts so watch(() => dpBridge.rawProvider, ...) in useVirtualDataset.ts triggers on provider swaps.
- [x] Include provider instance identity in IVirtualProviderSnapshot and classifyVirtualStateChange in cacheStateHelpers.ts / useVirtualDataset.ts.
- [x] Add unit tests verifying that swapping to a different provider with overlapping row IDs purges deliveredRowsCache and deliveredIndexCache.
