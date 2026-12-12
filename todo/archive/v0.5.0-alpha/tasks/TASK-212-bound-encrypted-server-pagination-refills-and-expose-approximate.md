# [TASK-212] Bound encrypted server pagination refills and expose approximate total semantics

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `@katlux/providers`
- **Type**: `Refactor`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:13:35.315Z
- **Updated**: 2026-12-11
- **Closed At**: 2026-12-11T11:28:06.165Z

---

## 1. Objective

During encrypted candidate verification on server-side pagination (`CFlatServerDataProvider.ts:76-82, 104`), per-page refill loops can trigger excessive sequential requests (e.g., 9 requests for page 1) and cause UI totals to jump unexpectedly (`137 -> 46 -> 22`). Because exact totals cannot be computed without breaking SSE confidentiality, pagination should bound refill requests and explicitly model approximate totals.

---

## 2. Scope & Requirements

- CFlatServerDataProvider.ts (lines 76-82, 104) and provider pagination state/docs

---

## 3. Notes

Reframed replacement for draft TASK-150. Exact totals across all pages are mathematically impossible in SSE without decrypting every candidate row (Security #1 > Performance/exactness).

---

## 4. Notes

Elevated from `post-opensource` to `v0.5.0-opensource` (Wave 4 — SSE Query Capability Matrix; required by `TASK-217` Phase 2).

---

## 5. Acceptance Criteria

- [x] Cap sequential candidate-verification refill requests per page fetch in CFlatServerDataProvider to a bounded maximum
- [x] Expose or clearly document approximate/upper-bound total semantics when server-side encrypted candidate verification is active
- [x] Add unit tests verifying bounded request counts and predictable page/total behavior
