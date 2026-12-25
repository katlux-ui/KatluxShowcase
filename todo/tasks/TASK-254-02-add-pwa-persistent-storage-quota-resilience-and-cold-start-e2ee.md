# [TASK-254-02] Add PWA persistent storage, quota resilience, and cold-start E2EE cache handling in CacheProvider

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`services/CacheProvider/**`)
- **Type**: `Feature`
- **Parent Task**: `TASK-254`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-14T23:53:17.447Z
- **Updated**: 2026-12-22

---

## 1. Objective

Installed PWAs rely on IndexedDB surviving browser eviction and handling quota limits gracefully during offline usage and cold starts without compromising E2EE zero-trust guarantees.

---

## 2. Scope & Requirements

- Add `navigator.storage.persist()` and `estimate()` support plus `QuotaExceededError` eviction/fallback to `KatluxIndexedDB` and `CIndexedDBCache`
- Verify E2EE cached envelope readability across PWA cold-start unlock flows and add unit tests

---

## 3. Notes

Independent of TASK-006 and TASK-253; provides durable IndexedDB storage foundation for both PWAs and two-way offline sync (TASK-253-02).

---

## 4. Acceptance Criteria

- [ ] Add opt-in `navigator.storage.persist()` request and `navigator.storage.estimate()` quota telemetry in `KatluxIndexedDB` and `CIndexedDBCache`
- [ ] Handle `QuotaExceededError` gracefully with LRU/oldest-entry eviction or fallback without crashing offline app flows
- [ ] Ensure zero-trust E2EE cold-start offline resilience (cached ciphertext remains readable once unlocked without persisting raw passphrases or `CryptoKey` material)
- [ ] Unit tests cover storage persistence calls, quota-exceeded fallback/eviction, and encrypted offline cold-start reads with `npm run ai:test` passing
