---
name: katlux-providers
description: Complete reference and atomic index for Katlux data management architecture (@katlux/providers). Links to dedicated specifications for ADataProvider, client/server providers, caching tiers, encryption, and auto-imported composables.
---

# Katlux Data Management Architecture (`@katlux/providers`) Master Index

> **Atomic Architecture**: Data providers and architectural subsystems are divided into atomic, focused specification files under [`providers/`](providers/). To minimize token consumption and avoid context bloat, read **only** the atomic provider file needed for your task.

## Project-Level Configuration

Provider defaults are registered under `katluxProviders` in `app.config.ts` (Nuxt), `createKatlux({ katluxProviders })` (standalone Vue 3 — see [katlux-config](../katlux-config/SKILL.md#standalone-vue-3--vite-installation--configuration)), or programmatically via `setGlobalDataProviderConfig({ locale })`:

```typescript
// Nuxt (app.config.ts) or standalone Vue 3 (createKatlux({ ... }))
katluxProviders: {
	locale: 'en-US', // Tier 2 fallback: instance locale -> project config -> $i18n.locale -> undefined
}
```

> **CSR vs. SSR Boundary**: All client-side providers (`CFlatClientDataProvider`, `CTreeClientDataProvider`, `CAPIFlatClientDataProvider`, `CAPITreeClientDataProvider`), HTTP API providers (`CAPIFlatServerDataProvider`, `CAPITreeServerDataProvider`), client caches, and `CWebCryptoEncryptionProvider` work identically in standalone Vue 3 (CSR) and Nuxt 3. Server-only features (`CServerSessionCache`, `CNodeCryptoEncryptionProvider`, server-written `HttpOnly` `CCookieCache`, `fetchWithSSR`/`getSSRData` hydration, and Nitro server routes) apply to Nuxt / Node.js server runtimes only.

---

## 1. Core Architecture & Base Engine

| Specification | Description | Primary Use Case | Spec Link |
| :--- | :--- | :--- | :--- |
| `ADataProvider` | Core abstract base class | Foundation for all providers. Constructor options, native state properties, observer events, URL serialization | [ADataProvider.md](providers/ADataProvider.md) |
| Core Types & Interfaces | Standard interfaces and enums | `IDataResult`, `IDataFilter`, `IDataSort`, `ECacheStrategy`, filter operators | [types.md](providers/types.md) |
| `useDataProvider` | Vue 3 reactivity bridge composable | Binds native `ADataProvider` to Vue refs (`pageData`, `loading`, `rowCount`), Pinia store sync, SSR cleanup | [useDataProvider.md](providers/useDataProvider.md) |
| `useVirtualDataset` | Virtual dataset & windowing bridge | Combines `useDataProvider` and `useVirtualScroll`, row delivery cache, encryption retention, page queue, selection | [useVirtualDataset.md](providers/useVirtualDataset.md) |
| React 18+ Integration | React integration guide | `useSyncExternalStore` binding for zero-overhead React 18+ concurrent rendering | [react-integration.md](providers/react-integration.md) |

---

## 2. Client-Side Data Providers

| Class | Description | Caching / Performance / Batching | Spec Link |
| :--- | :--- | :--- | :--- |
| `CFlatClientDataProvider` | In-memory client data engine | Instant sorting, complex AST filtering, local pagination for preloaded arrays. Progressive chunked ingestion via `batchSize`. | [CFlatClientDataProvider.md](providers/CFlatClientDataProvider.md) |
| `CTreeClientDataProvider` | Hierarchical client tree engine | Parent-child relationship management, recursive expansion, tree filtering. Progressive chunked tree ingestion via `batchSize`. | [CTreeClientDataProvider.md](providers/CTreeClientDataProvider.md) |
| `CAPIFlatClientDataProvider` | Remote fetch with client-side ops | Fetches dataset from API once, then performs all filtering/sorting locally. Supports sequential background batch ingestion (`batchSize`, `batchLoad: 'initially' \| 'onDemand'`). | [CAPIFlatClientDataProvider.md](providers/CAPIFlatClientDataProvider.md) |
| `CAPITreeClientDataProvider` | Remote hierarchical tree client provider | Fetches hierarchical data with client-side tree traversal, local filtering, and incremental batch ingestion (`batchSize`). | [CAPIFlatClientDataProvider.md](providers/CAPIFlatClientDataProvider.md) |

---

## 3. Server-Side Data Providers

| Class | Description | Protocol / Backend | Spec Link |
| :--- | :--- | :--- | :--- |
| `CAPIFlatServerDataProvider` | Remote HTTP REST flat server provider | Offloads pagination, sorting, and filter AST to backend endpoints via HTTP GET/POST | [CAPIFlatServerDataProvider.md](providers/CAPIFlatServerDataProvider.md) |
| `CFlatServerDataProvider` | Base remote server data provider | Generic server provider extensible for custom network layers (GraphQL, gRPC, RPC) | [CFlatServerDataProvider.md](providers/CFlatServerDataProvider.md) |
| `CTreeServerDataProvider` | Remote hierarchical tree server provider | Server-side lazy loading of child tree nodes and sub-branches | [CTreeServerDataProvider.md](providers/CTreeServerDataProvider.md) |
| `CAPITreeServerDataProvider` | Remote HTTP REST hierarchical tree server provider | Extends `CTreeServerDataProvider` with `RequestProvider` (API URL, caching, deduplication, `expandedNodes` query serialization) | [CAPITreeServerDataProvider.md](providers/CAPITreeServerDataProvider.md) |
| API Communication Protocol | Standard query params & filter JSON AST | Specification for backend developers to implement Katlux-compatible endpoints | [api-protocol.md](providers/api-protocol.md) |
| Provider Testing Isolation | Test patterns & `nuxtAppCompat` | Safe unit testing of server providers without full Nuxt runtime overhead | [testing-isolation.md](providers/testing-isolation.md) |

---

## 4. Infrastructure & Security Services

| Service | Description | Security / Features | Spec Link |
| :--- | :--- | :--- | :--- |
| `RequestProvider` | Resilient HTTP networking client | Request deduplication, automatic retries, exponential backoff, circuit breaking | [RequestProvider.md](providers/RequestProvider.md) |
| `RequestQueue` | Offline PWA operation queue | Queues mutations offline in IndexedDB, auto-flushes on reconnect | [RequestQueue.md](providers/RequestQueue.md) |
| `KatluxIndexedDB` | High-performance IndexedDB wrapper | Client-side persistent storage for offline data and large cache entries | [KatluxIndexedDB.md](providers/KatluxIndexedDB.md) |
| `CacheProvider` | Tiered multi-layer caching engine | Memory, BrowserSession, LocalStorage, IndexedDB, Cookie tiers | [caching.md](providers/caching.md) |
| `EncryptionProvider` & `CKeyManager` | WebCrypto & NodeCrypto cryptographic suite | AES-GCM, asymmetric hybrid, ADEK re-wrapping, RFC 8785 grants, domain KDF, TOFU pinning, streaming AEAD, blind indexing, wire-format interop | [encryption.md](providers/encryption.md) (Index: [threat-model](providers/encryption-threat-model.md) · [symmetric](providers/encryption-symmetric.md) · [asymmetric](providers/encryption-asymmetric.md) · [key-mgmt](providers/encryption-key-management.md) · [key-pinning](providers/encryption-key-pinning.md) · [streaming](providers/encryption-streaming.md) · [field-level](providers/encryption-field-level.md) · [searchable](providers/encryption-searchable.md) · [wire-format](providers/encryption-wire-format.md)) |

---

## 5. Auto-Imported Composables

| Composable | Description | Link |
| :--- | :--- | :--- |
| `useFilterLogic()`, `useSortLogic()` | Headless composables for input search & sort state | [composables.md](providers/composables.md) |
| `useDebounce()`, `useRemainingTime()` | Timing utilities for input throttling and session expiry | [composables.md](providers/composables.md) |
| `useKatluxContext()`, `useKatluxPreset()`, `useKatluxI18n()` | Cross-framework runtime context, preset switching, and locale formatting | [composables.md](providers/composables.md) |
| `useRequestProvider()`, `useRequestQueue()` | Global request client registry and offline sync queue access | [composables.md](providers/composables.md) |
