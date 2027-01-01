# [TASK-013-03] Implement CUnstorageCache adapter for Nitro unstorage

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/CacheProvider/CUnstorageCache.ts`)
- **Type**: `Feature`
- **Parent Task**: `TASK-013`
- **Related Tasks**: TASK-013-01
- **Assignee**: Unassigned
- **Created At**: 2027-01-01T14:25:37.782Z

---

## 1. Objective

Nuxt Nitro applications already provide unstorage with 20+ storage drivers. A thin ACacheProvider bridge avoids bundling driver dependencies while enforcing consistent millisecond TTL semantics.

---

## 2. Scope & Requirements

- Implement CUnstorageCache wrapping a configurable unstorage Storage mountpoint.
- Wrap stored values in ICacheEntry<T> so TTL expiration and getRemainingTime() work across drivers with or without native TTL.

---

## 3. Acceptance Criteria

- [ ] Maps ACacheProvider methods to configurable Nitro unstorage mountpoint (getItem, setItem, removeItem, getKeys).
- [ ] Wraps payloads in ICacheEntry<T> ({ data, timestamp, lifetime }) for accurate millisecond TTL enforcement and getRemainingTime() even on drivers without native TTL.
- [ ] No extra backend driver dependencies are bundled inside @katlux/providers.
