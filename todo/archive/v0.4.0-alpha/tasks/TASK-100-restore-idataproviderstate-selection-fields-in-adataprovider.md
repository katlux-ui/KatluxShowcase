# [TASK-100] Restore IDataProviderState selection fields in ADataProvider

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers (`packages/katlux-providers/**`)
- **Type**: `Task`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

`IDataProviderState<TRow>` (`packages/katlux-providers/services/types/data.ts:75-90`) is missing selection state fields (`selectedRows`, `selectAll`, `unselectedRows`, `selectAllScope`), and `ADataProvider` (`getState()`, `setState()`, `serializeState()`, `deserializeState()`) needs to read/update them.

---

## 2. Scope & Requirements

Restore selection state fields on `IDataProviderState<TRow>` and wire them through `ADataProvider` state and serialization methods.

---

## 3. Acceptance Criteria

- [x] Restore `selectedRows?: TRow[]`, `selectAll?: boolean`, `unselectedRows?: TRow[]`, and `selectAllScope?: 'page' | 'all'` on `IDataProviderState<TRow>` (`packages/katlux-providers/services/types/data.ts:75-90`).
- [x] Support reading and updating `selectedRows`, `selectAll`, `unselectedRows`, and `selectAllScope` in `ADataProvider.getState()`, `setState()`, `serializeState()`, and `deserializeState()`.
- [x] Add unit tests verifying `IDataProviderState` preserves `selectedRows` and `selectAll` through `getState`/`setState` and serialization.
