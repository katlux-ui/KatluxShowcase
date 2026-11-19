# [TASK-084] Implement fetchAll() on Server Tree Data Providers

- **Status**: `[~] IN PROGRESS`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

`CTreeServerDataProvider` and `CAPITreeServerDataProvider` do not implement `fetchAll()`. Charts or consumers bound to tree server providers cannot fetch the full unpaginated dataset without mutating `pageData`, `currentPage`, or `_requestGeneration`.

---

## 2. Scope & Requirements

- Implement `fetchAll()` on `CTreeServerDataProvider` (and `CAPITreeServerDataProvider` if needed) using `{ sideChannel: true }` and `pageSize: 0` without mutating `pageData`, `currentPage`, or `_requestGeneration`.
- Store unpaginated `fetchAll()` rows in a dedicated property not overwritten by `loadPageData()` or `onDataReceived`, and invalidate on `filter`, `sortList`, `refresh()`, or mutations.
- Add unit tests verifying `CTreeServerDataProvider.fetchAll()` does not overwrite `pageData` or `_requestGeneration`.

---

## 3. Acceptance Criteria

- [ ] Implement `fetchAll()` on `CTreeServerDataProvider` (and `CAPITreeServerDataProvider`) using `{ sideChannel: true }` and `pageSize: 0` without mutating `pageData`, `currentPage`, or `_requestGeneration`.
- [ ] Store unpaginated `fetchAll()` rows in a dedicated property not overwritten by `loadPageData()` or `onDataReceived`, and invalidate on `filter`, `sortList`, `refresh()`, or mutations.
- [ ] Add unit tests verifying `CTreeServerDataProvider.fetchAll()` fetches unpaginated data without overwriting `pageData` or `_requestGeneration`.
