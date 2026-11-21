# [TASK-096] IDataProviderState Missing selectedRows and selectAll

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers (`packages/katlux-providers/**`)
- **Type**: `bug`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

`selectedRows` and `selectAll` (along with `unselectedRows` and `selectAllScope`) are missing from `IDataProviderState` (`packages/katlux-providers/services/types/data.ts:75-90`) and `ADataProvider.getState()` / `setState()` (`ADataProvider.ts:485-570`), causing a breaking change.

---

## 2. Scope & Requirements

- Restore `selectedRows`, `selectAll`, `unselectedRows`, and `selectAllScope` on `IDataProviderState` and `ADataProvider` state lifecycle methods (`getState`, `setState`, `serializeState`, `deserializeState`).

---

## 3. Acceptance Criteria

- [x] Restore `selectedRows?: TRow[]`, `selectAll?: boolean`, `unselectedRows?: TRow[]`, and `selectAllScope?: 'page' | 'all'` on `IDataProviderState<TRow>` (`packages/katlux-providers/services/types/data.ts:75-90`).
- [x] Support reading/updating `selectedRows`, `selectAll`, `unselectedRows`, and `selectAllScope` in `ADataProvider.getState()`, `setState()`, `serializeState()`, and `deserializeState()` (`ADataProvider.ts:485-570`).
- [x] Add unit tests verifying `IDataProviderState` preserves `selectedRows` and `selectAll` through `getState`/`setState`.
