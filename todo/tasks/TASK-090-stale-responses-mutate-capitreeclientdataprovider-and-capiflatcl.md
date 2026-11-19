# [TASK-090] Stale responses mutate CAPITreeClientDataProvider and CAPIFlatClientDataProvider.setData()

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Bugfix`
- **Assignee**: Unassigned

---

## 1. Objective

Stale responses mutate `CAPITreeClientDataProvider` and `CAPIFlatClientDataProvider.setData()`:
- `CAPIFlatClientDataProvider.setData()` (`L43-47`) does not call `_bumpRequestGeneration()`, abort `_abortController`, or stop `_isStreamingBatches`.
- `CAPITreeClientDataProvider` lacks `_requestGeneration`, `_activeUrl`, and `_abortController` entirely (`L21-89, 135-157, 178-456, 524-558`).

---

## 2. Scope & Requirements

- Bump `_requestGeneration` and abort in-flight streams in `CAPIFlatClientDataProvider.setData()` (`L43-47`).
- Add `_requestGeneration`, `_activeUrl`, `_abortController`, and `_bumpRequestGeneration` across `CAPITreeClientDataProvider` (`L21-89, 135-157, 178-456, 524-558`).

---

## 3. Acceptance Criteria

- [ ] CAPIFlatClientDataProvider.setData() calls _bumpRequestGeneration(), aborts _abortController, and stops _isStreamingBatches.
- [ ] CAPITreeClientDataProvider implements _requestGeneration, _activeUrl, _abortController, and _bumpRequestGeneration() across its fetch/stream/setData paths.
- [ ] Add unit tests verifying stale in-flight responses are discarded after setData() or URL/request changes in CAPIFlatClientDataProvider and CAPITreeClientDataProvider.
