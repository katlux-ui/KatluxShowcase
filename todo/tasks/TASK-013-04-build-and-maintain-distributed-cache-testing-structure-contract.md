# [TASK-013-04] Build and maintain distributed cache testing structure (contract suite, fakes, opt-in Redis integration)

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/tests/CacheProvider/**`)
- **Type**: `Testing`
- **Parent Task**: `TASK-013`
- **Related Tasks**: TASK-013-02, TASK-013-03
- **Assignee**: Unassigned
- **Created At**: 2027-01-01T14:25:38.067Z

---

## 1. Objective

Distributed cache adapters require reliable verification without making Redis a hard dependency for offline unit tests. We need a maintainable, reusable testing structure covering unit fakes, cross-instance invalidation, and opt-in real Redis/Valkey integration testing.

---

## 2. Scope & Requirements

- Create a reusable contract test suite and in-memory fake Redis client under packages/katlux-providers/tests/CacheProvider/.
- Add cross-instance sharing and invalidation tests (two independent instances backed by the same fake or real store).
- Add an opt-in REDIS_URL-gated integration suite for real Redis/Valkey verification (real PX TTL, PTTL, multi-page SCAN + UNLINK, unstorage fs/redis drivers) that skips when REDIS_URL is unset.
- Document how to run and extend the distributed cache contract/integration test suite for future adapters.

---

## 3. Acceptance Criteria

- [ ] Reusable distributed cache contract test suite covers get/set/remove/removeByPrefix/getRemainingTime/getKeyList/cleanupExpired, TTL/PTTL, prefix isolation, encrypted envelope serialization, and factory server-only guards.
- [ ] In-memory fake Redis client verifies exact SET PX, GET, PTTL (-2 -> null), DEL/UNLINK, multi-page SCAN cursor looping (never KEYS *), and circuit-breaker/fallback recovery without external services.
- [ ] CUnstorageCache tests use unstorage memory driver (plus optional fs driver) to verify ICacheEntry<T> TTL enforcement and mountpoint scoping.
- [ ] Cross-instance sharing and invalidation test verifies two independent instances sharing one store (Instance A sets -> Instance B hits -> Instance A removeByPrefix -> Instance B returns null).
- [ ] Opt-in real Redis/Valkey integration suite runs when REDIS_URL is set (testing real PX expiry, decreasing PTTL, and >100-key SCAN cursor pagination) and cleanly skips when unset so npm run ai:test stays fast and offline.
- [ ] Includes brief maintainer guide/README or inline docs explaining how to run the opt-in Redis integration tests locally (e.g. Docker redis:7-alpine) and keep contract tests in sync for future cache backends.
