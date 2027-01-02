# [TASK-013-01] Extend cache types, enum, and CacheProviderFactory for Redis and Unstorage

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/types/cache.ts`)
- **Type**: `Feature`
- **Parent Task**: `TASK-013`
- **Assignee**: Unassigned
- **Created At**: 2027-01-01T14:25:37.271Z

---

## 1. Objective

Cache strategy enum, centralized cache option types, and factory resolution need to support distributed server-side adapters (Redis and Nitro unstorage) without breaking existing cache strategies.

---

## 2. Scope & Requirements

- Extend ECacheStrategy and cache option interfaces in services/types/cache.ts.
- Update CacheProviderFactory to instantiate CRedisCache and CUnstorageCache with option forwarding and server-only guards.

---

## 3. Acceptance Criteria

- [ ] ECacheStrategy enum includes Redis and Unstorage entries.
- [ ] Cache option interfaces (IRedisCacheOptions, IUnstorageCacheOptions, client/storage interfaces) are exported via centralized cache types.
- [ ] CacheProviderFactory resolves Redis and Unstorage strategies and enforces server-only guards.
