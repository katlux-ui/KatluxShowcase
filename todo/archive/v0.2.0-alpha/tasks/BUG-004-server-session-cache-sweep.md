# [BUG-004] Server Session Cache Sweeps on Every Write at Capacity

- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (High)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `CServerSessionCache`
- **Assignee**: Antigravity

---

## Description
When the cache reaches its maximum capacity (`storage.size >= MAX_SERVER_SESSIONS`), the system calls `purgeExpiredServerSessions()` without a batch limit.
This iterates over all 5,000 sessions to clear expired keys. If there are no expired keys, it falls back to deleting exactly one LRU session.
Because it only frees one slot, the very next `set()` operation will hit the MAX limit again, triggering another full O(N * M) sweep across all sessions. This causes massive synchronous blocking on the server event loop during steady-state high load.

---

## Proposed Fix
- [x] When at capacity, bypass the full sweep and immediately evict the oldest LRU session(s).
- [x] Alternatively, pass a strict batch limit to `purgeExpiredServerSessions` (e.g. `maxSessionsToCheck = 50`) on every cycle to ensure bounding.

---

## Technical Notes
- Ensure that the memory bounds logic properly reduces the `size` map length before returning.
