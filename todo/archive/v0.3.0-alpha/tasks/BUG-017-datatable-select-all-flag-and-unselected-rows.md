# [BUG-017] KDatatable Select-All Flag Architecture & Unselected Row Exclusions

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`KDatatable`, `useKDatatableLogic`, `KBulkActions`), `@katlux/providers` (`ADataProvider`, `CFlatClientDataProvider`)
- **Reported**: 2026-10-07
- **Resolved**: 2026-10-07
- **Assignee**: AI Agent

---

## Resolution Summary (Option 2 Architecture)

1. **Pure Headless Data Layer (`ADataProvider` & `useDataProvider`)**:
   - Removed all selection properties (`selectedRows`, `selectAll`, `unselectedRows`, `selectAllScope`, `getSelectedRows()`) from `ADataProvider`, `CFlatClientDataProvider`, and `useDataProvider`.
   - `ADataProvider` focuses strictly on headless data operations: fetching, caching (Memory/IDB/Cookies), sorting, filtering, and pagination.
   - Eliminates cross-component selection collisions and paradoxes when multiple components (e.g. multiple tables, or a table and a combobox) share the same provider instance.

2. **Component-Level Selection in `KDatatable` (Zero-Boilerplate Default)**:
   - Selection state (`selectedRows`, `selectAll`, `unselectedRows`, `selectAllScope`) is owned and managed directly within `KDatatable` (`useKDatatableLogic`).
   - If a developer simply specifies `<KDatatable :dataProvider="dp" :bulkActions="actions" />`, `KDatatable` manages internal reactive state automatically with zero setup required.

3. **Multi-Page Selection Retention**:
   - Selecting individual rows on Page 1 preserves those selections when navigating to Page 2, Page 3, etc. Navigating pages does not discard user selections.

4. **Configurable `selectAllScope` (`'page' | 'dataset'`)**:
   - Added `selectAllScope: 'page' | 'dataset'` prop to `KDatatable` and `useKDatatableLogic` (Default: `'page'`).
   - `'page'` mode: Header checkbox toggles selection for the current page only, appending to `selectedRows`.
   - `'dataset'` mode: Header checkbox toggles `selectAll = true` as a fast flag without duplicating row instances in memory.
   - When `virtualScroll: true`, `selectAllScope` automatically defaults to `'dataset'` (and warns if explicitly set to `'page'`).

5. **Exclusion Tracking (`unselectedRows`)**:
   - When `selectAll === true` in `'dataset'` mode, deselecting any row records that row in `unselectedRows` and transitions the header checkbox into an `indeterminate` state.
   - Re-clicking the header checkbox resets all selections (`selectAll = false`, `selectedRows = []`, `unselectedRows = []`).

6. **External Access via `v-model`**:
   - Developers who need external access to selection state can bind:
     - `v-model:selectedRows`
     - `v-model:unselectedRows`
     - `v-model:selectAll`
     - `v-model:selectAllScope`

7. **Rich Bulk Action Payload & Visual Feedback**:
   - `KBulkActions` receives and passes full context (`isAllSelected`, `selectedRowKeys`, `unselectedRowKeys`, `selectedRows`, `unselectedRows`, `filter`) attached non-enumerably to the payload array for both array iteration and object destructuring.
   - Visual feedback displays exclusion count when items are excluded (e.g. `All items selected (N excluded)`).

8. **Comprehensive Unit & Integration Tests**:
   - Unit tests in `KDatatable.logic.spec.ts`, `KBulkActions.logic.spec.ts`, and component tests in `tests/toolkit/KDatatable.dataset-selection.test.ts`, verifying multi-page retention, fast dataset flags, exclusion tracking, and virtual scroll compatibility.

## Description

Currently, the header "Select All" checkbox in `KDatatable` only selects rows present on the currently active page. For client-side data providers with large datasets (thousands of records), populating all record IDs into an array causes severe memory and performance overhead. For server-side data providers, it is fundamentally impossible to fetch or store all record IDs on the client side.

To resolve this, "Select All" must operate as a special boolean flag (`isAllSelected` / `selectAll`), overriding individual row selection arrays and passing the selection state parameter directly to bulk action callbacks.

### Configurable Select-All Scope (`selectAllScope`)

To preserve backward compatibility and safeguard against accidental destructive bulk operations across entire datasets, components and DataProviders must support a configurable selection scope option:

- **Property**: `selectAllScope: 'page' | 'dataset'` (Default: `'page'`)
- **Behavior**:
  - `'page'` *(Default)*: Clicking the header "Select All" checkbox selects **only the active page's rows**, populating `selectedRowKeys` with the active page's keys (legacy/safe behavior).
  - `'dataset'`: Clicking the header "Select All" checkbox activates global dataset selection (`isAllSelected = true`, `unselectedRowKeys = []`), overriding row selection arrays and tracking deselected exclusions in `unselectedRowKeys`.

### Deselection in Select-All Mode (Unselected Array Architecture)

When `selectAllScope === 'dataset'` and `isAllSelected` is active:
1. We cannot construct an array containing all remaining selected row IDs across the dataset.
2. Deselecting a row while `isAllSelected === true` adds that row's ID/key to an `unselectedRowKeys` (or `excludedKeys`) array.
3. The header "Select All" checkbox transitions to an **indeterminate state** (`indeterminate = true`).
4. Bulk action handlers receive the complete selection state context:
   - `isAllSelected: boolean`
   - `selectedRowKeys: Key[]`
   - `unselectedRowKeys: Key[]`
   - `filter: IFilterGroup`
5. Once the user clicks the header "Select All" checkbox again (from either checked or indeterminate state), it resets all selection states (`isAllSelected = false`, `selectedRowKeys = []`, `unselectedRowKeys = []`).

---

## Expected Behavior

1. **Configurable Scope (`selectAllScope`)**:
   - `selectAllScope = 'page'` (default): Select-all checkbox toggles row selection for the current page only.
   - `selectAllScope = 'dataset'`: Select-all checkbox toggles global dataset flag (`isAllSelected = true`).
2. **Select-All Flag Override**:
   - When `selectAllScope === 'dataset'`, checking header "Select All" sets `isAllSelected = true` and resets `unselectedRowKeys = []` without building an in-memory array of all global row keys.
3. **Exclusion Tracking (`unselectedRowKeys`)**:
   - Deselecting a row while `isAllSelected === true` pushes the row's key to `unselectedRowKeys`.
   - The header checkbox displays an indeterminate visual state.
4. **Bulk Action Signature Update**:
   - Bulk action callbacks receive full context: `action({ isAllSelected, selectedRowKeys, unselectedRowKeys, filter })`.
5. **Reset Behavior**:
   - Clicking header checkbox while in checked or indeterminate state completely clears selection (`isAllSelected = false`, `selectedRowKeys = []`, `unselectedRowKeys = []`).

---

## Reproduction Steps

1. Open a datatable with pagination and bulk actions enabled.
2. Click the header "Select All" checkbox.
3. Notice that currently only rows on page 1 are selected.
4. Deselect one row on page 1: notice there is no `unselected` tracking mechanism to communicate exclusions to bulk action handlers.
