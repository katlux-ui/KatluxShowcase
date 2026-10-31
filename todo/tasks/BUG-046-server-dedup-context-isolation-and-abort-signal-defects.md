# [BUG-046] Server Request Deduplication Lacks Session Context/Cookie Forwarding, Abort Fan-Out & `useRequestEvent` SSR Crash

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (Critical / Security & Stability)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CAPIFlatServerDataProvider.ts`, `RequestProvider`, `resolveContext`
- **Related Files**: `packages/katlux-providers/services/DataProvider/` (request deduplication cache, context resolution, offline queue)
- **Assignee**: Unassigned

---

## Description

The technical audit identified several unresolved server-side request deduplication and lifecycle bugs:

1. **Missing Authentication & Cookie Forwarding in Dedup Key**:
   - Server request deduplication is isolated per invocation map, but the cache key lacks session identity or forwarded auth cookies. Unauthenticated or cross-tenant deduplication risks serving cached authenticated responses across tenant boundaries.

2. **SSR Crash on Missing Global `useRequestEvent`**:
   - `resolveContext()` relies on `globalThis.useRequestEvent` to capture SSR request headers and cookies.
   - Nuxt does not attach `useRequestEvent` to `globalThis` in standard SSR node environments, causing `TypeError: globalThis.useRequestEvent is not a function` during SSR runs.

3. **Abort Signal Fan-Out Hazard**:
   - When multiple concurrent callers join an in-flight deduplicated request, they share the leader's `AbortSignal`.
   - If the leader request is cancelled (e.g. user navigates away or types a new search query), its abort signal propagates and cancels the in-flight request for all $N$ independent subscribers who still need the data.
   - Conversely, if a subscriber cancels, it cannot abort its own interest without affecting others.

4. **Premature `setCurrentPage` Resolution**:
   - `loadMore` / `nextPage` synchronously awaits `setCurrentPage()` in server providers, which resolves immediately before asynchronous server data has arrived, breaking sequential pagination state.

5. **Static `encSuffix` Cache Key Invalidation Failure**:
   - `encSuffix` uses a static `'1'` for `CryptoKey` / key map caching. When keys rotate, cache entries are not invalidated, causing stale or decryption failure errors.

6. **Undocumented Unencrypted `FormData` / `Blob` in Offline Queue**:
   - `FormData` and `Blob` payloads are serialized as raw base64 strings into the IndexedDB offline queue without encryption, bypassing field and payload encryption controls.

---

## Acceptance Criteria

1. **Tenant- and Auth-Aware Deduplication Key**:
   - Incorporate user/tenant identity and authorization tokens/cookies into deduplication hash keys.
2. **Safe SSR Context Resolution**:
   - Replace direct reliance on `globalThis.useRequestEvent` with Nuxt's auto-imported `useRequestEvent()` or inject the event via Nitro plugin / server context.
3. **Independent Abort Handling via Multi-Subscriber Bridge**:
   - Connect subscriber abort signals independently. Only abort the underlying network fetch when *all* subscribers have aborted.
4. **Asynchronous Page Navigation Synchronization**:
   - Ensure `nextPage()` / `loadMore()` in server providers returns a promise that resolves only after network data is received and processed.
5. **Dynamic `encSuffix` Key Invalidation**:
   - Ensure key rotation updates the cache key suffix or invalidates the cache map.
6. **Encrypted Offline Queue for Binary Payloads**:
   - Document or apply payload encryption to `FormData` / `Blob` base64 entries stored in IndexedDB.
