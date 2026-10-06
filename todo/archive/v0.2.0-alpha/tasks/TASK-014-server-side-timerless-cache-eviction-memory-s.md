# [TASK-014] Server-Side Timerless Cache Eviction & Memory Safeguards
- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Completed Date**: 2026-09-15
- **Target Milestone**: `v0.2.0-alpha`
- **Component / Package**: `@katlux/providers` / `CSessionCache` (now `CServerSessionCache`)
- **Description**:
  Eliminated unmanaged background `setInterval` timers on the server in the session cache. Replaced active interval timers with passive/lazy eviction strategies to prevent process shutdown delays, race conditions during tests, and failures in serverless isolates.
- **Key Implementation Details**:
  - **Lazy Eviction on Read**: TTL is checked on every `get()` call. Stale entries are evicted on-demand, eliminating the need for background sweep timers.
  - **Watermark & Bounded Map**: `MAX_SERVER_SESSIONS = 5000` cap. When the session map size reaches this threshold during `set()`, `purgeExpiredServerSessions()` is called synchronously — first evicting all expired entries across all sessions, then FIFO-evicting the oldest session bucket(s) until the map is within bounds.
  - **`purgeExpiredServerSessions()`**: Static synchronous method that iterates all session buckets, removes expired cache entries (keyed by `'cache:'` prefix), and deletes empty session buckets. Falls back to FIFO LRU eviction if still over limit.
  - **No default `setInterval`**: Server-side timer is entirely removed from the default initialization path. Opt-in sweep scheduling can be implemented externally by server administrators if needed.
  - **`cleanupExpired()` method**: Retained and updated to cover both client (`sessionStorage`) and server (global Map) paths — callable on demand by application code.
- **Verification**:
  - Logic validated through `CSessionCache.spec.ts` and `CSessionCache.cleanup.spec.ts`.
  - Note: This work was incorporated into `CSessionCache`, which is being renamed to `CServerSessionCache` as part of TASK-012.
