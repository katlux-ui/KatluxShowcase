# [TASK-013-02] Implement CRedisCache distributed cache adapter

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/CacheProvider/CRedisCache.ts`)
- **Type**: `Feature`
- **Parent Task**: `TASK-013`
- **Related Tasks**: TASK-013-01
- **Assignee**: Unassigned
- **Created At**: 2027-01-01T14:25:37.529Z

---

## 1. Objective

In-process CApplicationCache is not shared across horizontally scaled server instances. A Redis/Valkey/Dragonfly-compatible ACacheProvider adapter is needed for shared caching and cross-instance invalidation.

---

## 2. Scope & Requirements

- Implement CRedisCache with injectable Redis-compatible client interface, native millisecond PX TTL, PTTL, cursor-based SCAN + UNLINK/DEL, and configurable keyPrefix.
- Add circuit-breaker with throttled warning logs and graceful CApplicationCache fallback when fallbackToMemory is true.

---

## 3. Acceptance Criteria

- [ ] Implements ACacheProvider methods (get, set, remove, removeByPrefix, getRemainingTime, getKeyList, cleanupExpired) with PX TTL and PTTL inspection.
- [ ] removeByPrefix and getKeyList use cursor-based SCAN + batched UNLINK/DEL (never KEYS *).
- [ ] Preserves encrypted envelopes (__encrypted: true) during serialization.
- [ ] Circuit-breaker throttles warnings, falls back to CApplicationCache when fallbackToMemory is true, propagates errors when false, and recovers automatically.
