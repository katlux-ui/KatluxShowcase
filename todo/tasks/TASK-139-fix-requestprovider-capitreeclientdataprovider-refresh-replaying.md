# [TASK-139] Fix RequestProvider / CAPITreeClientDataProvider refresh() replaying POST requests

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: @katlux/providers
- **Type**: `bug`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:42:24.046Z
- **Updated**: 2026-11-26
- **Closed At**: 2026-11-26T17:43:17.665Z

---

## 1. Objective

In the tree API client provider, `refresh()` replays the last write request instead of re-fetching data.

- `RequestProvider` records the "last request" regardless of HTTP method, and `refresh()` replays it verbatim.
- Live test finding: With `refreshOnMutation` enabled, `create()` sent `POST` twice and never sent a `GET`; every subsequent `refresh()` re-sent the same `POST`. The flat provider behaves correctly and sends `GET`. This results in duplicate records or repeated side effects on the server.

Affected Files:
- `RequestProvider.ts:175-193`
- `CAPITreeClientDataProvider.ts:169-197`

---

## 2. Scope & Requirements

@katlux/providers RequestProvider and CAPITreeClientDataProvider

---

## 3. Acceptance Criteria

- [x] Only save the last request state for GET requests in RequestProvider.
- [x] Ensure CAPITreeClientDataProvider.create() with refreshOnMutation and subsequent refresh() calls send GET instead of replaying POST.
- [x] Add unit tests verifying refresh() after mutations does not replay write requests.
