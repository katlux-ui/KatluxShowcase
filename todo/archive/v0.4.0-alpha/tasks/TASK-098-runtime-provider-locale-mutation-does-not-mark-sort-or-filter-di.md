# [TASK-098] Runtime provider.locale Mutation Does Not Mark Sort or Filter Dirty

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers (`packages/katlux-providers/**`)
- **Type**: `bug`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

While `sortLogic.ts` now uses `Intl.Collator(locale, { numeric: true })`, `ADataProvider.locale` (`ADataProvider.ts:18`, `CFlatClientDataProvider.ts:335, 418`, `CTreeClientDataProvider.ts:120`) is a plain property rather than a setter or `setLocale()` method, so changing `provider.locale` after initial load does not set `_sortDirty = true` / `_filterDirty = true` or invalidate `_sortedNodeIdsCache`.

---

## 2. Scope & Requirements

- Add a `locale` getter/setter and `setLocale()` on `ADataProvider` that marks sort/filter dirty and invalidates tree sort/filter caches.

---

## 3. Acceptance Criteria

- [x] Convert `ADataProvider.locale` (`packages/katlux-providers/services/DataProvider/ADataProvider.ts:18`) into a reactive getter/setter (plus `setLocale(locale?: string)`) that marks `_sortDirty = true`, `_filterDirty = true`, and invalidates `CTreeClientDataProvider._sortedNodeIdsCache` / `_filteredNodesCache` when changed at runtime, and falls back to the active platform/i18n locale when unset.
- [x] Add unit tests verifying runtime `provider.locale` changes re-sort client/tree providers with the new locale.
