# [TASK-013] Server-Side Distributed Cache Integrations (Redis, Key-Value DB, Nitro Unstorage)

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`services/CacheProvider/**`, `services/types/cache.ts`)
- **Related Files**: `packages/katlux-providers/services/CacheProvider/ACacheProvider.ts`, `packages/katlux-providers/services/CacheProvider/CacheProviderFactory.ts`, `packages/katlux-providers/services/types/cache.ts`
- **Assignee**: Unassigned

---

## 1. Problem Statement & Motivation

Currently, Katlux provides 7 cache strategies in `CacheProviderFactory`:
- **Client-Side (Browser)**: `Memory`, `BrowserSession`, `LocalStorage`, `IndexedDB`, `Cookie` (isolated per user's browser).
- **Server-Side (Node.js SSR / API)**: `CApplicationCache` (`ECacheStrategy.Application`) and `CServerSessionCache` (`ECacheStrategy.ServerSession`).

Both `CApplicationCache` and `CServerSessionCache` store their entries in a **Node.js in-process `Map`** (`new Map()` in RAM).
- While `CApplicationCache` is shared across requests hitting a **single** Node.js process, it is **not shared across multiple server instances**.
- When scaling horizontally (Kubernetes pods, Docker Swarm replicas, PM2 cluster workers, or Serverless/Edge functions), each container maintains an isolated in-memory `Map`. When Instance A caches or invalidates a query (e.g. via `refreshOnMutation` / `removeByPrefix`), Instance B continues serving stale data or suffers cache misses.

Because `ACacheProvider` already defines 100% asynchronous (`Promise`-based) methods (`get`, `set`, `remove`, `removeByPrefix`, `getRemainingTime`, `getKeyList`, `cleanupExpired`), distributed network-backed cache providers can plug directly into `CacheProviderFactory` with **zero breaking changes** to `RequestProvider` or `CAPIFlatServerDataProvider` / `CAPITreeServerDataProvider`.

---

## 2. Proposed Architecture & Providers

### 2.1. `CRedisCache` (`ECacheStrategy.Redis`)
Direct distributed cache adapter targeting Redis, Dragonfly, Valkey, or compatible clients (`ioredis` / `node-redis` / custom RESP or HTTP client):
- **Native Millisecond TTL (`PX`)**:
  - `set<T>(key, data, lifetime)` serializes the payload (preserving Katlux's encrypt-before-cache envelope when encryption is enabled) and writes via `SET <keyPrefix><key> <payload> PX <lifetime>`.
  - Redis handles expiration natively, making `cleanupExpired()` a fast no-op unless fallback storage is active.
- **Remaining TTL Inspection**:
  - `getRemainingTime(key)` queries Redis `PTTL <keyPrefix><key>` (returns `null` if key does not exist or `-2`).
- **Non-Blocking Prefix Invalidation (`SCAN` + `DEL`/`UNLINK`)**:
  - `removeByPrefix(prefix)` and `getKeyList()` use cursor-based `SCAN 0 MATCH <keyPrefix><prefix>* COUNT 100` (never blocking `KEYS *` in production) followed by batched `UNLINK` / `DEL`, ensuring mutations (`create`, `update`, `delete`) invalidate cached pages across **all** server nodes simultaneously.
- **Circuit-Breaker & Graceful In-Memory Fallback**:
  - If Redis is unreachable, times out, or drops connection, `CRedisCache` logs a throttled warning and transparently falls back to `CApplicationCache` (when `fallbackToMemory: true`, default `true`) so SSR and API routes never crash.

### 2.2. `CUnstorageCache` (`ECacheStrategy.Unstorage`)
Native bridge connecting Katlux's `ACacheProvider` to Nuxt Nitro's built-in [`unstorage`](https://unstorage.unjs.io/) layer (`useStorage()`):
- Maps `ACacheProvider` methods to a configurable Nitro storage mountpoint (default `'cache'` or `'katlux'`):
  - `getItem(key)` / `setItem(key, entry, { ttl })` / `removeItem(key)` / `getKeys(prefix)`.
- Wraps stored payloads in `ICacheEntry<T>` (`{ data, timestamp, lifetime }`) to guarantee consistent millisecond TTL enforcement and `getRemainingTime()` accuracy even across `unstorage` drivers that do not support native TTL (such as filesystem, memory, or HTTP drivers).
- Enables instant compatibility with 20+ backends supported by Nitro (`redis`, `upstash`, `cloudflare-kv-binding`, `vercel-kv`, `s3`, `mongodb`, `planetscale`, `fs`) without bundling extra driver dependencies inside `@katlux/providers`.

---

## 3. Credentials, Configuration & Security Ergonomics

### 3.1. Server-Only Execution & Credential Isolation
- Distributed cache providers execute **strictly on the server** (`typeof window === 'undefined'` / SSR / Nitro API routes).
- If invoked on the client browser, methods safely no-op and return `null` / `[]`.
- Connection credentials (`REDIS_URL`, passwords, tokens) must **only** reside in server-side environment variables or private Nitro config, never in client-exposed `runtimeConfig.public`.

### 3.2. Configuration Patterns (`CRedisCache.configure()`)
Provide three ergonomic ways for applications to configure connections:

1. **Environment Variables (Zero-Boilerplate Default)**:
   Automatically reads `process.env.KATLUX_REDIS_URL || process.env.REDIS_URL || process.env.NUXT_REDIS_URL` on first server request if not explicitly configured:
   ```bash
   # .env (Server-only)
   REDIS_URL="redis://:mySecretPassword@127.0.0.1:6379/0"
   ```

2. **Explicit Programmatic Configuration (e.g., in a Nitro Server Plugin)**:
   ```ts
   // server/plugins/katlux-cache.ts
   import { CRedisCache } from '@katlux/providers'

   export default defineNitroPlugin(() => {
     CRedisCache.configure({
       url: process.env.REDIS_URL,
       host: process.env.REDIS_HOST,
       port: Number(process.env.REDIS_PORT || 6379),
       username: process.env.REDIS_USERNAME,
       password: process.env.REDIS_PASSWORD,
       db: 0,
       tls: process.env.REDIS_TLS === 'true' ? {} : undefined,
       keyPrefix: 'katlux:cache:',
       connectTimeoutMs: 2000,
       fallbackToMemory: true
     })
   })
   ```

3. **Bring-Your-Own-Client (Dependency Injection)**:
   Allow passing an existing `ioredis`, `redis`, or `@upstash/redis` client instance (or custom `IRedisClientAdapter`) so applications reuse their existing connection pool:
   ```ts
   CRedisCache.configure({
     client: existingIoRedisInstance,
     keyPrefix: 'katlux:cache:',
     fallbackToMemory: true
   })
   ```

4. **Nitro Storage Mountpoint Configuration (for `CUnstorageCache`)**:
   ```ts
   // nuxt.config.ts
   export default defineNuxtConfig({
     nitro: {
       storage: {
         katlux: {
           driver: 'redis',
           url: process.env.REDIS_URL
         }
       }
     }
   })
   ```
   ```ts
   CUnstorageCache.configure({
     mountpoint: 'katlux', // maps to useStorage('katlux')
     keyPrefix: 'cache:'
   })
   ```

### 3.3. Per-User / Auth Tenant Isolation & Encryption Compatibility
- Inherits `RequestProvider`'s existing security guarantees:
  - Requests carrying user `Cookie` or `Authorization` headers are either isolated by hashed identity (`hashIdentity`) in the cache key or skipped unless explicitly permitted, preventing cross-tenant data leaks on shared Redis instances.
  - When `encryption.enabled: true` is configured on a `DataProvider`, `RequestProvider`'s encrypt-before-cache pipeline encrypts the full envelope **before** calling `CRedisCache.set()` / `CUnstorageCache.set()`, ensuring Redis only ever stores ciphertext at rest.

---

## 4. Acceptance Criteria

- [ ] **Types & Enum Extension (`services/types/cache.ts`)**:
  - Add `Redis = 'Redis'` and `Unstorage = 'Unstorage'` to `ECacheStrategy`.
  - Define `IRedisCacheOptions`, `IRedisClientAdapter`, and `IUnstorageCacheOptions` interfaces and export them from `@katlux/providers`.
- [ ] **`CRedisCache` Implementation (`services/CacheProvider/CRedisCache.ts`)**:
  - Implement `ACacheProvider` contract (`get`, `set`, `remove`, `removeByPrefix`, `getRemainingTime`, `getKeyList`, `cleanupExpired`).
  - Support `CRedisCache.configure(options)` with URL/credentials, `keyPrefix`, custom client injection, and automatic `process.env.REDIS_URL` detection.
  - Use non-blocking `SCAN` iteration for `removeByPrefix` and `getKeyList`.
  - Implement circuit-breaker fallback to `CApplicationCache` when Redis connection fails or is unconfigured in local dev.
- [ ] **`CUnstorageCache` Implementation (`services/CacheProvider/CUnstorageCache.ts`)**:
  - Implement `ACacheProvider` contract bridging to Nitro's `useStorage(mountpoint)` (or injected `Storage` instance).
  - Enforce accurate millisecond TTL via `ICacheEntry<T>` metadata + native driver TTL option.
- [ ] **Factory & Guard Updates**:
  - Register `ECacheStrategy.Redis` and `ECacheStrategy.Unstorage` lazy loaders in `CacheProviderFactory.ts`.
  - Update `RequestProvider.ts` shared-cache auth guard (`isSharedServerCache`) so `CRedisCache` and `CUnstorageCache` apply the same cookie/auth isolation protections as `CApplicationCache`.
- [ ] **Documentation & Skill Sync**:
  - Update `.agents/skills/katlux-providers/providers/caching.md` and `packages/katlux-mcp` provider/type schemas with `ECacheStrategy.Redis`, `ECacheStrategy.Unstorage`, and configuration examples.

---

## 5. Verification Plan

- **Multi-Node Coherence Unit Tests**:
  - Simulate two independent server processes (Instance A & Instance B with separate local memory maps) sharing a single backing Redis/Unstorage store.
  - Verify that a `CAPIFlatServerDataProvider` fetch on Instance A populates the shared cache for Instance B (`$fetch` called only once across both instances).
  - Verify that a mutation (`provider.delete()` / `provider.create()` / `provider.update()`) on Instance A invalidates the cached entries for Instance B via `removeByPrefix`.
- **Resilience & Circuit-Breaker Tests**:
  - Verify that when Redis throws `ECONNREFUSED` or times out mid-request, `CRedisCache` seamlessly falls back to `CApplicationCache` without throwing unhandled rejections.
- **Security & Encryption-at-Rest Tests**:
  - Verify that with `encryption: { enabled: true }`, raw values stored inside Redis / Unstorage are encrypted envelopes (`__encrypted: true`), never plaintext.
