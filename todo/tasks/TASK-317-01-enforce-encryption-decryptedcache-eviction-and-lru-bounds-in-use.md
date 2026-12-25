# [TASK-317-01] Enforce encryption.decryptedCache eviction and LRU bounds in useVirtualDataset

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts`)
- **Type**: `Security Hardening`
- **Parent Task**: `TASK-317`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T22:44:15.022Z

---

## 1. Objective

In `useVirtualDataset.ts`, `deliveredRowsCache` (`Map<unknown, T>`) and `deliveredIndexCache` (`Map<number, T>`) call `writeRowsToCache(..., false)` (`reset = false`) during virtual-scroll page loads and `pageSwitch` updates without checking `provider.encryption?.decryptedCache` or applying an LRU cap. When `KDatatable`, `KDataIterator`, or `KTree` binds an encrypted provider with `decryptedCache: false` (the default zero-trust setting), visited decrypted rows remain retained in component RAM across page switches and scroll windows until filter/sort changes or unmount.

---

## 2. Scope & Requirements

- Update `useVirtualDataset.ts` to inspect the active provider's `encryption?.enabled` and `encryption?.decryptedCache` settings when writing and pruning `deliveredRowsCache` and `deliveredIndexCache`.
- Evict non-visible / previous-page decrypted rows on `pageSwitch` and virtual window shifts when `decryptedCache` is false/unset while preserving selection ID tracking.
- Bound `deliveredRowsCache` to `maxDecryptedCacheSize` (default 5000) when `decryptedCache: true` is opted into.
- Add unit tests for pagination switches, virtual-scroll window pruning, and selection preservation under `decryptedCache: false` and `decryptedCache: true` without internal task IDs in test descriptions or filenames.

---

## 3. Acceptance Criteria

- [ ] When the bound provider has `encryption.enabled` and `encryption.decryptedCache !== true`, `useVirtualDataset` evicts previous-page and off-screen decrypted rows from `deliveredRowsCache` and `deliveredIndexCache` on pagination switches and virtual-scroll window shifts
- [ ] Multi-page and virtual selection (`selectedRows`, `selectAll`, `unselectedRows`, `isRowSelected`) continues to function accurately without keeping unselected off-screen decrypted rows cached in memory when `decryptedCache` is false
- [ ] When `encryption.decryptedCache === true`, `deliveredRowsCache` enforces a bounded capacity aligned with `maxDecryptedCacheSize` without dropping currently visible rows
- [ ] Unit tests cover `decryptedCache: false` eviction and `decryptedCache: true` bounded retention across pagination and virtual scrolling, and `npm run ai:test` and `npm run ai:check` pass
