# [BUG-109] Component Logic Composables Capture props.dataProvider at Setup Instead of Reacting to Provider Swaps

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/components/{KDatatable,KCombobox,KPagination,KTreeView,KTree}/**`)
- **Type**: `Bugfix`
- **Related Tasks**: BUG-105
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Multiple component logic composables capture `props.dataProvider` (and derived properties like `idKey` or `expandedNodes`) by value during `setup()` instead of passing a reactive getter `() => props.dataProvider` to `useDataProvider`:
1. `KDatatable.logic.ts:57, 84, 200`: calls `useDataProvider(props.dataProvider)` by value and captures `const idKey = (props.dataProvider as any)?.idKey || 'id'` once at setup.
2. `KDataIterator.logic.ts:86, 95`: calls `useDataProvider(props.dataProvider)` by value and captures `const idKey` once at setup.
3. `KCombobox.logic.ts:154, 190, 630, 666`: calls `useDataProvider(props.dataProvider)` by value and does not watch `() => props.dataProvider` to reset `loadedOptions` and re-resolve `selectedItems`.
4. `KPagination.logic.ts:30-31`: captures `const dp = props.dataProvider` and `const dpBridge = dp ? useDataProvider(dp) : null` at setup; all watchers and `pageClicked` remain bound to the initial provider instance when `:dataProvider` is replaced.
5. `KTreeView.logic.ts:131, 203, 284`: calls `useDataProvider(props.dataProvider)` by value and captures `props.dataProvider?.expandedNodes` once at setup.
6. `KTree.logic.ts:159-170`: initializes `expandedNodes` from `props.dataProvider?.expandedNodes` once at setup without re-syncing `expandedNodes` or `searchtext` filter when `props.dataProvider` swaps.

---

## 2. Scope & Requirements

- Pass `() => props.dataProvider` to `useDataProvider` in `KDatatable.logic.ts`, `KDataIterator.logic.ts`, `KCombobox.logic.ts`, `KPagination.logic.ts`, and `KTreeView.logic.ts`.
- Replace setup-captured `idKey`, `dp`, and `expandedNodes` references with reactive getters/watchers that re-sync when `props.dataProvider` is swapped.
- Add unit tests verifying live `:dataProvider` prop replacement across all affected components.

---

## 3. Acceptance Criteria

- [x] In KDatatable.logic.ts (L57, L84, L200) and KDataIterator.logic.ts (L86, L95), pass () => props.dataProvider to useDataProvider(...) and compute idKey dynamically from props.dataProvider so swapping the dataProvider prop updates rows, pagination, filters, and selection keys reactively.
- [x] In KCombobox.logic.ts (L154, L190, L630, L666), pass () => props.dataProvider to useDataProvider(...) and watch () => props.dataProvider to reset/resync loadedOptions, lastAppendedPage, and selectedItems when the provider instance changes.
- [x] In KPagination.logic.ts (L30-31 and watchers/pageClicked), replace the setup-captured const dp = props.dataProvider with reactive access to props.dataProvider and useDataProvider(() => props.dataProvider) so pagination state and page clicks always target the active provider after a prop swap.
- [x] In KTreeView.logic.ts (L131, L203, L284) and KTree.logic.ts (L159-170), pass () => props.dataProvider to useDataProvider(...) and watch () => props.dataProvider to re-sync expandedNodes and active search filter when the provider prop changes.
- [x] Add unit tests verifying reactive provider prop swapping across KDatatable, KDataIterator, KCombobox, KPagination, KTreeView, and KTree.
