# [TASK-214] Remove stale KProductItemData/KProductRowAction imports and verify server fetchAll() contract

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/providers`
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:13:35.505Z
- **Updated**: 2026-12-11
- **Closed At**: 2026-12-11T17:23:23.568Z

---

## 1. Objective

`KProductItemData` and `KProductRowAction` were removed from `@katlux/providers`, but `global.d.ts` and toolkit `module.ts` still reference them. In addition, server `fetchAll()` no longer populates `pageData` and its intended state contract should be verified and documented.

---

## 2. Scope & Requirements

- global.d.ts and packages/katlux-toolkit module.ts
- Server DataProvider fetchAll() contract and tests

---

## 3. Notes

Trimmed replacement for draft TASK-163. Dropped obsolete loadMore item, intentional fail-closed encrypted filter error, intentional Tier-2 locale fallback, and duplicate useChartData item (TASK-157).

---

## 4. Notes

- Removed stale `KProductItemData` and `KProductRowAction` ambient imports/type aliases from `packages/katlux-providers/global.d.ts` and `packages/katlux-toolkit/src/module.ts`, and rebuilt `@katlux/providers` (`dist/index.d.ts`).
- Verified the server `fetchAll()` contract across `CFlatServerDataProvider`, `CAPIFlatServerDataProvider`, `CTreeServerDataProvider`, and `CAPITreeServerDataProvider`: `fetchAll()` is an intentional side-channel operation (`pageSize: 0`, `sideChannel: true`) that stores results in `unpaginatedData` / `allData` and calls `notify()` without mutating `pageData`, `currentPage`, `pageSize`, `rowCount`, `_allData`, or `_requestGeneration`.
- Updated `CFlatServerDataProvider` (`setEncryption`, `clearEncryption`, `setPageDataHandler`) to invalidate `_unpaginatedData` cleanly, corrected stale JSDoc in `ADataProvider.ts`, `CFlatServerDataProvider.ts`, and `CTreeServerDataProvider.ts`, added unit tests in `tests/unit/providers/serverProviderFetchAll.test.ts`, and synced showcase docs, MCP provider manifests, and `.agents/skills/katlux-providers` docs.
- Verified `npm run ai:check` (13 targets, 0 errors) and `npm run ai:test` (493 files / 3570 tests passed).

---

## 5. Acceptance Criteria

- [x] Remove or update stale KProductItemData and KProductRowAction imports/references in global.d.ts and toolkit module.ts
- [x] Verify and document (or fix if unintended) the server fetchAll() / pageData state contract
- [x] npm run ai:check and npm run ai:test pass
