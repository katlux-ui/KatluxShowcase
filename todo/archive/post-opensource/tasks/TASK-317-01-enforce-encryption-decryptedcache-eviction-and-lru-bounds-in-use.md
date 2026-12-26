# [TASK-317-01] Enforce encryption.decryptedCache eviction and LRU bounds in useVirtualDataset

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts`)
- **Type**: `Security Hardening`
- **Parent Task**: `TASK-317`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T22:44:15.022Z
- **Updated**: 2026-12-26
- **Closed At**: 2026-12-26T01:16:39.503Z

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

## 3. Notes

Implemented encryption.decryptedCache eviction and bounded LRU enforcement in useVirtualDataset:
- Added `encryption` option surface to `IDataProviderLike` and `IVirtualEncryptionCachePolicy` in `packages/katlux-toolkit/types.ts`.
- Added `resolveVirtualEncryptionCachePolicy` and `DEFAULT_VIRTUAL_DECRYPTED_CACHE_SIZE` (5000) in `packages/katlux-toolkit/src/runtime/composables/virtualDataset/cacheStateHelpers.ts`, plus redundant no-op notification handling in `classifyVirtualStateChange` so trailing async `setCurrentPage` notifications do not prematurely invalidate opt-in cached pages.
- Updated `packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts` to evict previous-page and off-screen decrypted rows from `deliveredRowsCache`, `deliveredIndexCache`, and `loadedPages` on pagination switches, virtual window shifts, and scope disposal when `encryption.enabled` and `encryption.decryptedCache !== true`, while preserving multi-page/virtual selection state.
- Enforced bounded LRU retention aligned with `encryption.maxDecryptedCacheSize` (default 5000) when `encryption.decryptedCache === true` without dropping currently visible rows.
- Added comprehensive unit tests in `packages/katlux-toolkit/tests/composables/useVirtualDataset.encryptionCache.spec.ts` and updated 3 cross-page cache retention tests in `packages/katlux-toolkit/tests/composables/useVirtualDataset.spec.ts` to opt into `decryptedCache: true`.
- Synced showcase docs (`apps/showcase/pages/providers/composables/useVirtualDataset.vue`), skills (`.agents/skills/katlux-providers/providers/useVirtualDataset.md`), and rebuilt MCP manifests (`npm --workspace=@katlux/mcp-helper run build:manifests`).

Verification:
- `npm run ai:test -- packages/katlux-toolkit/tests/composables/useVirtualDataset.spec.ts packages/katlux-toolkit/tests/composables/useVirtualDataset.encryptionCache.spec.ts packages/katlux-toolkit/tests/composables/useVirtualDataset.errorRecovery.spec.ts packages/katlux-toolkit/tests/composables/useVirtualDataset.treeSelection.spec.ts packages/katlux-toolkit/tests/composables/useVirtualDataset.branches.spec.ts`: 5 files / 50 tests passed.
- `npm run ai:test -- packages/katlux-toolkit/tests/ tests/toolkit/`: 171 files / 985 tests passed.
- `npm run ai:test -- packages/katlux-mcp-helper/tests/ packages/katlux-mcp-core/tests/`: 43 files / 564 tests passed.
- `npm run ai:check`: passed across all 13 monorepo targets (0 errors).
- Full `npm run ai:test`: passed everywhere except 2 pre-existing unrelated failures in `tests/pages/` (e.g. `BUG-079-demo-crypto-and-ssr-hydration.test.ts` checking `encryption-field-level.md`).

---

## 4. Acceptance Criteria

- [x] When the bound provider has `encryption.enabled` and `encryption.decryptedCache !== true`, `useVirtualDataset` evicts previous-page and off-screen decrypted rows from `deliveredRowsCache` and `deliveredIndexCache` on pagination switches and virtual-scroll window shifts
- [x] Multi-page and virtual selection (`selectedRows`, `selectAll`, `unselectedRows`, `isRowSelected`) continues to function accurately without keeping unselected off-screen decrypted rows cached in memory when `decryptedCache` is false
- [x] When `encryption.decryptedCache === true`, `deliveredRowsCache` enforces a bounded capacity aligned with `maxDecryptedCacheSize` without dropping currently visible rows
- [x] Unit tests cover `decryptedCache: false` eviction and `decryptedCache: true` bounded retention across pagination and virtual scrolling, and `npm run ai:test` and `npm run ai:check` pass
