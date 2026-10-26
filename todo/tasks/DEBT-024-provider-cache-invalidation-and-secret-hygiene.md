# [DEBT-024] Provider Cache Invalidation Scope, LocalStorage Write Amplification & Secret Export Hygiene (Minor Audit Findings)

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium / Providers & Storage Performance)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` / `LocalStorageCache.ts`, `RequestProvider`, `encryptedDataList.get.ts`
- **Related Files**: `packages/katlux-providers/services/CacheProvider/LocalStorageCache.ts`, `packages/katlux-providers/services/DataProvider/CAPIFlatServerDataProvider.ts`, `apps/showcase/server/api/encryptedDataList.get.ts`
- **Assignee**: Unassigned

---

## Description

The security audit identified several minor architectural and performance defects in the data and cache providers layer:

1. **Global Cache Invalidation Blast Radius (`removeByPrefix`)**:
   - Calling `removeByPrefix(apiUrl)` without request/session context clears cached responses across *all* server sessions instead of scoping invalidation to the active tenant or user session.

2. **LocalStorage Write Amplification on Read (`LocalStorageCache.get`)**:
   - `LocalStorageCache.get()` writes `lastAccessed` timestamp back to `localStorage` on *every single read* operation (`localStorage.setItem()`).
   - This creates continuous synchronous disk/storage I/O overhead on every cache hit, degrading frontend rendering performance.

3. **Fallback Error Heuristic Collision (`isAuthOrDecryptionError`)**:
   - `isAuthOrDecryptionError()` uses substring matching (`"decryption failed"`, `"unauthorized"`) that matches the provider's own wrapper message, erroneously triggering legacy fallback retries on generic runtime errors.

4. **Secret Key Export in Server Demo Route**:
   - `apps/showcase/server/api/encryptedDataList.get.ts` directly exports `DEMO_ENCRYPTION_KEY` and `DEMO_HMAC_KEY` from the server route file, violating key encapsulation practices.

5. **Server Provider Single-Page Chart Constraint**:
   - In chart integration components, server-side data providers only load and visualize the current page slice rather than querying aggregated dataset statistics.

---

## Acceptance Criteria

1. **Scoped Prefix Invalidation**:
   - Require or default session/tenant prefix keys in `removeByPrefix()` so cache invalidation on server providers affects only the caller's session.
2. **Decoupled or Throttled `lastAccessed` Updates**:
   - Remove synchronous `localStorage.setItem()` on every cache read, or throttle timestamp updates (e.g. at most once every 60 seconds per key or in memory).
3. **Precise Error Discrimination**:
   - Refactor `isAuthOrDecryptionError()` to check typed error codes (e.g. `ERR_CRYPTO_DECRYPT_FAILED`, `ERR_AUTH_UNAUTHORIZED`) rather than loose substring checks on error messages.
4. **Encapsulate Demo Keys**:
   - Remove named exports of `DEMO_ENCRYPTION_KEY` and `DEMO_HMAC_KEY` from `encryptedDataList.get.ts`; move to an internal or server-only utility file.
5. **Chart Query Documentation / Aggregation**:
   - Document server provider chart limitations or introduce an aggregated query mode for visualization components.
