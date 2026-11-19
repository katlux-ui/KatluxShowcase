# [TASK-092] Stale responses mutate CAPITreeClientDataProvider and CAPIFlatClientDataProvider.setData()

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers (packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider.ts, CAPITreeClientDataProvider.ts)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Stale responses mutate `CAPITreeClientDataProvider` and `CAPIFlatClientDataProvider.setData()`:
- `CAPIFlatClientDataProvider.setData()` (`L43-47`) does not call `_bumpRequestGeneration()`, abort `_abortController`, or stop `_isStreamingBatches`.
- `CAPITreeClientDataProvider` lacks `_requestGeneration`, `_activeUrl`, and `_abortController` entirely (`L21-89, 135-157, 178-456, 524-558`).

---

## 2. Scope & Requirements

- Update `CAPIFlatClientDataProvider.setData()` (`L43-47`) to bump request generation and abort in-flight streams.
- Add `_requestGeneration`, `_activeUrl`, `_abortController`, and `_bumpRequestGeneration()` to `CAPITreeClientDataProvider`.

---

## 3. Acceptance Criteria

- [x] `CAPIFlatClientDataProvider.setData()` (`L43-47`) calls `_bumpRequestGeneration()`, aborts `_abortController`, and stops `_isStreamingBatches`.
- [x] `CAPITreeClientDataProvider` implements `_requestGeneration`, `_activeUrl`, `_abortController`, and `_bumpRequestGeneration()` across `L21-89, 135-157, 178-456, 524-558` to ignore stale responses and abort in-flight requests.
