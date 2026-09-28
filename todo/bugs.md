# Bugs Tracker

## Open Bugs

### [BUG-001] Bulk Actions & Select All Missing Active Filter Context & Selection Reset on Filter Changes
- **Status**: `[ ] OPEN`
- **Priority**: `P1 (High)`
- **Component / Package**: `@katlux/toolkit` (`KDatatable`, `KBulkActions`), `@katlux/providers` (`ADataProvider`, `CFlatClientDataProvider`)
- **Reported**: 2026-09-28
- **Description**:
  When `selectAll` is checked on a datatable while a filter is active, bulk actions currently do not receive or consider the active filter, and changing/clearing the filter does not invalidate the existing `selectAll` / `selectedRows` state:
  1. **Missing Filter Parameter in Bulk Actions**: When `selectAll` is `true`, bulk actions need to target filtered records (e.g. backend mutation `WHERE <filter>` on server providers, or `filteredData` on client providers). Currently, `action(selectedRows, selectAll)` does not receive the active filter parameter.
  2. **Selection Invalidation on Filter Mutation**: If a user selects rows or checks `selectAll` on filtered records, and subsequently mutates or clears the filter, `selectAll` remains `true` (or `selectedRows` retains previous rows), which could dangerously execute bulk actions across an unintended dataset.
  3. **Client-side Filtered Records Helper**: Client-side providers (`CFlatClientDataProvider`) need an explicit way (such as `dataProvider.getSelectedRows()`) to retrieve all filtered records when `selectAll === true`.
- **Expected Behavior**:
  - `KBulkActions` passes the active `filter` to bulk action callbacks: `action(selectedRows, selectAll, filter)`.
  - Mutating or clearing `filter` in `ADataProvider` or `KDatatable` automatically resets `selectAll = false` and `selectedRows = []`.
  - Client data providers expose `getSelectedRows()` returning `filteredData` when `selectAll === true`.
  - `KBulkActions` UI text reflects filtered scope: `"All {count} filtered items selected"`.
- **Reproduction**:
  1. In a datatable with bulk actions, apply a search query or filter.
  2. Check the header "Select All" checkbox (`selectAll = true`).
  3. Clear or change the search query. Note that `selectAll` stays `true`.
  4. Trigger a bulk action: notice that the action callback is not passed the filter that was active.

## Resolved Bugs

All bugs and audit defects resolved during Milestone `v0.2.0-alpha` have been migrated to the milestone archive:
👉 **[`todo/completed/milestone-v0.2.0-alpha.md`](milestone-v0.2.0-alpha.md#resolved-bugs--audit-remediation)**

Summary of resolved bug categories:
- **Default Preset Bulk Actions Alignment**: Synchronized `useState`, `presetCookie`, and `PresetResolver` across initial load and reactive updates.
- **Preset Synchronization & Modern Style Isolation**: Fixed multi-preset cookie race conditions and eliminated style leakage.
- **Chart Canvas Re-render & Lifecycle Leaks**: Fixed unmounted canvas redraw exceptions and infinite re-render loops.
- **Component State & Form Interactivity**: Fixed reactive input, combobox, datepicker, and tree state synchronization.
- **Provider, SSR Hydration & Caching Leaks**: Fixed multi-user cache boundaries, bounded in-memory eviction, and SSR security guards.

