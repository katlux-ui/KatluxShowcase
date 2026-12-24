# [TASK-253-02] Implement two-way offline-first IndexedDB sync and parametric conflict resolution in DataProviders

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`services/DataProvider/**`)
- **Type**: `Feature`
- **Parent Task**: `TASK-253`
- **Related Tasks**: TASK-253-01
- **Assignee**: Unassigned
- **Created At**: 2026-12-14T23:52:53.804Z
- **Updated**: 2026-12-22

---

## 1. Objective

`ADataProvider` subclasses lack two-way offline-first IndexedDB persistence/reconciliation and configurable conflict resolution when offline mutations diverge from server state.

---

## 2. Scope & Requirements

- Add parametric two-way offline-first local database synchronization and dirty-record overlay tracking to `ADataProvider` backed by `KatluxIndexedDB` / `CIndexedDBCache`
- Implement configurable conflict resolution policies (`server-wins`, `client-wins`, `last-write-wins`, custom callback) preserving E2EE ciphertext-at-rest invariants

---

## 3. Notes

Works with HTTP sync or WebSocket delta sync (TASK-006) via TASK-253-01 sync events.

---

## 4. Acceptance Criteria

- [ ] Two-way offline-first IndexedDB local store sync (`KatluxIndexedDB` / `CIndexedDBCache`) persisting dataset snapshots and pending local mutation overlays across client and server `ADataProvider` families
- [ ] Parametric conflict resolution (`server-wins`, `client-wins`, `last-write-wins`, and custom `(local, remote, ctx)` callback) using version/ETag/updatedAt metadata and surfaced conflict events
- [ ] Zero-trust E2EE compatibility: offline snapshots and pending overlays remain encrypted at rest with no plaintext key material stored in IndexedDB
- [ ] Unit tests covering two-way sync, all conflict resolution strategies, and encrypted offline storage with `npm run ai:test` passing
