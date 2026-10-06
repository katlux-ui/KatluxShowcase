# [TASK-007] Cache Eviction Strategies & Storage Quota Guard
- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Completed Date**: 2026-09-21
- **Target Milestone**: `v0.2.0-alpha`
- **Component / Package**: `@katlux/providers` / Cache
- **Assignee**: Antigravity Agent
- **Description**:
  Prevent `LocalStorage` or `IndexedDB` quota exceeded errors by implementing an LRU (Least Recently Used) cache eviction policy with configurable quotas and graceful in-memory fallback.
- **Key Implementation Details**:
  - **LRU Metadata & Tracking**: Added `lastAccessed` timestamp and `accessCount` to `ICacheEntry<T>`, updated upon every successful cache hit in `CLocalStorageCache` and `CIndexedDBCache`.
  - **Quota Configuration (`ICacheQuotaOptions`)**: Configurable `maxEntries`, `maxSizeBytes`, `quotaThresholdRatio` (default 0.80), and `fallbackToMemory` (default true).
  - **Storage Usage Estimation & Proactive Eviction**: Added `estimateStorageUsage()` to monitor storage footprint. When reaching the 80% watermark, `evictLRU()` proactively purges the oldest / least accessed cache entries.
  - **Reactive Quota Recovery & Memory Fallback**: On `QuotaExceededError` during `setItem()` or transaction writes, automatically executes LRU eviction and retries the write. If storage remains constrained or unavailable, smoothly diverts storage operations to `CMemoryCache` without throwing fatal consumer exceptions.
- **Verification**:
  - Unit tests: `packages/katlux-providers/services/CacheProvider/CLocalStorageCache.quota.spec.ts` (4 tests) and `CIndexedDBCache.quota.spec.ts` (4 tests) — all 8 passing.
