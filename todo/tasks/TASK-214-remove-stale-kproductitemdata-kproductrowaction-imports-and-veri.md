# [TASK-214] Remove stale KProductItemData/KProductRowAction imports and verify server fetchAll() contract

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit`, `@katlux/providers`
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:13:35.505Z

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

## 4. Acceptance Criteria

- [ ] Remove or update stale KProductItemData and KProductRowAction imports/references in global.d.ts and toolkit module.ts
- [ ] Verify and document (or fix if unintended) the server fetchAll() / pageData state contract
- [ ] npm run ai:check and npm run ai:test pass
