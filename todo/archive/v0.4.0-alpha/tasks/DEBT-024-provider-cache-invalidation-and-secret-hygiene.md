# [DEBT-024] Provider Cache Invalidation Scope, LocalStorage Write Amplification & Secret Export Hygiene (Minor Audit Findings)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium / Providers & Storage Performance)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` / `LocalStorageCache.ts`, `RequestProvider`, `encryptedDataList.get.ts`
- **Related Files**: `packages/katlux-providers/services/CacheProvider/LocalStorageCache.ts`, `packages/katlux-providers/services/DataProvider/CAPIFlatServerDataProvider.ts`, `apps/showcase/server/api/encryptedDataList.get.ts`
- **Assignee**: AI Agent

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

1. **[x] Scoped Prefix Invalidation**:
   - Require or default session/tenant prefix keys in `removeByPrefix()` so cache invalidation on server providers affects only the caller's session.
2. **[x] Decoupled or Throttled `lastAccessed` Updates**:
   - Remove synchronous `localStorage.setItem()` on every cache read, or throttle timestamp updates (e.g. at most once every 60 seconds per key or in memory).
3. **[x] Precise Error Discrimination**:
   - Refactor `isAuthOrDecryptionError()` to check typed error codes (e.g. `ERR_CRYPTO_DECRYPT_FAILED`, `ERR_AUTH_UNAUTHORIZED`) rather than loose substring checks on error messages.
4. **[x] Encapsulate Demo Keys**:
   - Remove named exports of `DEMO_ENCRYPTION_KEY` and `DEMO_HMAC_KEY` from `encryptedDataList.get.ts`; move to an internal or server-only utility file.
5. **[x] Chart Query Documentation / Aggregation**:
   - Document server provider chart limitations or introduce an aggregated query mode for visualization components.

---

## Resolution Details

1. **Scoped Prefix Invalidation**:
   - In `CServerSessionCache.ts`, refactored `removeByPrefix()` so that absence of session context logs a safe warning and avoids cross-session purging. Global purge across all server sessions now strictly requires explicit opt-in (`{ allSessions: true }`).
   - Updated `CAPIFlatServerDataProvider`, `CAPITreeServerDataProvider`, `CAPIFlatClientDataProvider`, and `CAPITreeClientDataProvider` to pass `this.context` to `removeByPrefix(this.apiUrl, this.context)`.
   - Updated showcase mutation endpoints (`exampleDataList.put.ts`, `exampleDataList.delete.ts`) to pass `event` context.
   - Added unit tests in `CServerSessionCache.spec.ts` verifying session-isolated cache invalidation and blast-radius protection.

2. **LocalStorage & IndexedDB Read Throttling (`accessThrottleMs`)**:
   - Added `accessThrottleMs` (defaulting to 60,000ms / 60s) to `ICacheQuotaOptions`.
   - In `CLocalStorageCache.ts`, implemented in-memory access tracking (`inMemoryAccessMeta: Map<string, { lastAccessed, accessCount }>`) and throttled `localStorage.setItem` write-back on `get()`. Overlayed in-memory access metadata during `evictLRU()` for zero disk I/O reads and precise eviction decisions.
   - Added read write-throttling to `CIndexedDBCache.ts`.
   - Added unit tests in `CLocalStorageCache.quota.spec.ts` verifying write throttling on rapid reads.

3. **Precise Error Discrimination (`isAuthOrDecryptionError`)**:
   - Defined typed error constants in `cryptoUtils.ts`: `ERR_CRYPTO_DECRYPT_FAILED`, `ERR_AUTH_UNAUTHORIZED`, `ERR_CRYPTO_TAG_MISMATCH`, and `ERR_CRYPTO_AUTH_FAILED`.
   - Refactored `isAuthOrDecryptionError()` to check typed error codes (`KNOWN_AUTH_DECRYPT_ERROR_CODES`) and discriminating error messages, eliminating loose substrings (`'decrypt'`, `'tag'`, `'aad'`, `'mac'`) that previously caused collisions with runtime wrapper errors.
   - Added unit tests in `isAuthOrDecryptionError.spec.ts` covering WebCrypto, Node crypto, typed error codes, recursive `err.cause`, and negative cases.

4. **Encapsulate Demo Keys**:
   - Removed named exports `export const DEMO_ENCRYPTION_KEY` and `export const DEMO_HMAC_KEY` from `apps/showcase/server/api/encryptedDataList.get.ts`, making them internal module constants.
   - Updated `encryptedDataList.spec.ts` to import `DEMO_SERVER_PASSPHRASE` from `apps/showcase/config/demoCrypto.ts`.

5. **Chart Query Documentation / Single-Page Architecture**:
   - Documented in `.agents/skills/katlux-components/SKILL.md`, `.agents/skills/katlux-components/components/KLineChart.md`, `.agents/skills/katlux-components/components/KScatterChart.md`, `.agents/skills/katlux-providers/providers/CAPIFlatServerDataProvider.md`, and `scatter.vue` that server data providers load one page by design to support future zooming/navigation, and that `pageSize: -1` or client-side providers should be used for full unpaginated datasets.

