# [TASK-006] WebSocket / SSE Real-time Reactive Provider & Tag Broadcast Architecture

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`services/RequestProvider/**`, `services/DataProvider/**`), `@katlux/toolkit` (`composables/**`)
- **Related Files**:
  - `packages/katlux-providers/services/RequestProvider/RealtimeProvider.ts`
  - `packages/katlux-providers/services/RequestProvider/RealtimeHub.ts`
  - `packages/katlux-providers/services/RequestProvider/RequestProviderRegistry.ts`
  - `packages/katlux-providers/services/RequestProvider/RequestProvider.ts`
  - `packages/katlux-providers/services/DataProvider/ADataProvider.ts`
  - `packages/katlux-providers/services/DataProvider/CRealtimeDataProvider.ts`
- **Assignee**: Unassigned

---

## 1. Problem Statement & Motivation

Currently, Katlux data synchronization is request/response driven via `RequestProvider`:
- `RequestProviderRegistry` and `useRequestProvider(provider, tags)` allow tagging providers (e.g. `['invoices', 'orders']`), but `RequestProviderRegistry.notifyMutation(tags)` only notifies providers within the **same browser tab** where the mutation originated.
- When User A upserts, updates, or deletes a record on the server, User B (or another open tab/component listening to those tags) does not receive real-time signals or granular dataset deltas.
- Furthermore, real-time streaming is needed both for **structured `ADataProvider` views** (Flat & Tree, Client & Server datatables, lists, charts) and for **standalone non-DataProvider state** (KPI cards, notifications, live status trackers, streaming job progress).

---

## 2. Architecture Overview

### 2.1. Transport Layer (`services/RequestProvider/`) — Placed Beside `RequestProvider`

1. **`RealtimeProvider` (`services/RequestProvider/RealtimeProvider.ts`)**:
   - Standalone, framework-agnostic client streaming transport engine supporting **WebSocket (`ws://`, `wss://`)**, **Server-Sent Events (`EventSource`)**, and **Stateless Cursor Polling (`poll`)** fallback.
   - Can be used **standalone** (without any `ADataProvider`) for arbitrary real-time data, status streams, notifications, or KPI metrics, **or** attached to any `ADataProvider` / `RequestProvider`.
   - **Multiplexed Tag Subscriptions**: Subscribes to resource `tags: string[]` (e.g. `['orders', 'inventory']`) over a shared connection.
   - **Batch-by-Batch Socket Streaming & Frame Coalescing**:
     - Supports sequential batch ingestion frames (`type: 'batch'`) over WebSocket/SSE so large datasets can stream batch-by-batch over a single connection and seamlessly transition to live delta events (`insert`, `update`, `upsert`, `delete`).
     - Supports incoming micro-batch coalescing (`batchIntervalMs`, e.g. `16ms`–`50ms`) to buffer high-frequency event bursts and dispatch them in a single `batchUpdates()` tick.
   - **Encryption & Cache Integration**:
     - Uses `EncryptionProvider` (`CWebCryptoEncryptionProvider`) to decrypt incoming encrypted event payloads and encrypt outgoing WebSocket frames.
     - Updates or invalidates `CacheProvider` (`CMemoryCache`, `CIndexedDBCache`, `CLocalStorageCache`, `CBrowserSessionCache`) on incoming deltas.

2. **`RequestProviderRegistry` Real-Time Tag Bridge (`services/RequestProvider/RequestProviderRegistry.ts`)**:
   - Extends `RequestProviderRegistry` so registered providers (`RequestProvider` and `ADataProvider` instances with `tags: string[]`) automatically react when `RealtimeProvider` receives a server broadcast for a matching tag:
     - **Granular Event (`insert` | `update` | `upsert` | `delete` | `batch` | `snapshot`)**: Dispatches `applyRealtimeEvent(event)` to matching `ADataProvider` instances and triggers `onDataReceived` / listeners on standalone `RequestProvider` instances.
     - **Invalidation Event (`invalidate`)**: Invokes `RequestProviderRegistry.notifyMutation(tags)` to refresh matching GET providers.

3. **`RealtimeHub` (`services/RequestProvider/RealtimeHub.ts`)**:
   - Server-side tag broadcaster and delta ring-buffer manager.
   - When any server API route upserts, updates, or deletes data (or when `RequestProvider` sends a tagged mutation), calling `RealtimeHub.publish(tag, event)` broadcasts the signal/delta to all connected clients subscribed to `tag`.

---

### 2.2. Universal `ADataProvider` Integration (Flat & Tree, Client & Server)

Real-time updates are not limited to flat client providers; all four `ADataProvider` families handle `IRealtimeEvent<TRow>`:

| Provider Family | Real-Time Event Handling (`insert`, `update`, `upsert`, `delete`, `batch`, `snapshot`, `invalidate`) |
| :--- | :--- |
| **Flat Client** (`CFlatClientDataProvider`, `CAPIFlatClientDataProvider`, `CRealtimeDataProvider`) | Applies granular mutations directly to `allData` in memory and persists updated dataset to configured `cacheStrategy` (`Memory`, `IndexedDB`, etc.). Marks `_filterDirty` / `_sortDirty` and recomputes `rowMap` & `pageData` locally without full page refresh. Sequential `batch` frames feed directly into `isBatchLoading`, `batchProgress`, and `onBatchLoaded`. |
| **Tree Client** (`CTreeClientDataProvider`, `CAPITreeClientDataProvider`) | Inserts, updates, upserts, or deletes hierarchical nodes in `allData` and rebuilds the tree (`_applyTreeData`) while **preserving `expandedNodes`** so open tree branches stay expanded during live updates. |
| **Flat Server** (`CFlatServerDataProvider`, `CAPIFlatServerDataProvider`) | 1. **`update` / `upsert` (existing row in current page)**: Patches matching row in `pageData` in-place immediately without a network round-trip and updates/evicts cache.<br>2. **`insert` / `delete` / `invalidate`**: Evicts stale page cache entries in `requestProvider.cacheProvider` and either patches `pageData` + `rowCount` optimistically or triggers a debounced `refresh(true)` to maintain server-side sort/filter/pagination accuracy. |
| **Tree Server** (`CTreeServerDataProvider`, `CAPITreeServerDataProvider`) | Patches visible `pageData` nodes in-place on `update`, or invalidates cache and refreshes expanded branches on structural `insert` / `delete`. |

---

### 2.3. Stateless & Edge Environment Architecture (Cloudflare Workers, Vercel Edge, Serverless)

Because stateless edge workers do not share in-process memory across isolates and may terminate long-lived HTTP connections:

1. **Pluggable Server Backplane (`IRealtimePubSubAdapter`)**:
   - **Default (`CMemoryPubSubAdapter`)**: Zero-dependency in-memory pub/sub and bounded ring-buffer for single-node Node.js, SSR, and local development.
   - **Distributed / Edge Adapters (Bring-Your-Own-Client)**: Simple `publish(tag, event)` / `subscribe(tag, callback)` / `getHistory(tag, sinceEventId)` interface compatible with Cloudflare Durable Objects (WebSocket Hibernation), Redis Pub/Sub, Upstash HTTP, or Nitro `unstorage` (complementing `[TASK-013]`).
2. **Delta Catch-Up Cursor (`Last-Event-ID` / `?since=<eventId>`)**:
   - Every published event receives a monotonic `eventId`.
   - `RealtimeHub` retains a bounded ring-buffer of recent tag deltas. When a stateless edge worker closes an SSE stream or a client reconnects, `RealtimeProvider` sends `Last-Event-ID` / `?since=<eventId>` to replay only missed deltas without reloading the full dataset.
3. **Graceful Transport Fallback (`'websocket' -> 'sse' -> 'poll'`)**:
   - If WebSockets or streaming SSE are unavailable on a strictly stateless edge route, `RealtimeProvider` can fall back to cursor-based delta polling (`GET ?tags=...&since=<eventId>`), feeding returned events into the exact same reactive pipeline.

---

## 3. Zero Third-Party Dependency Policy

- **No 3rd-party packages required**:
  - **Client**: Uses standard browser-native `WebSocket`, `EventSource` (SSE), and `fetch` APIs.
  - **Server**: Uses `h3` (already a core dependency of `@katlux/providers`) for SSE streams (`createEventStream` / standard chunked `text/event-stream` responses) and Nitro/H3 native WebSocket hooks (`defineWebSocketHandler` via built-in `crossws`).
  - **Distributed Backplanes**: Uses dependency injection (`IRealtimePubSubAdapter`) so applications on Redis, Upstash, or Cloudflare Durable Objects pass their existing client/binding without bloating `@katlux/providers` bundle size.

---

## 4. Acceptance Criteria

- [ ] **Transport & Hub (`services/RequestProvider/`)**:
  - Implement `RealtimeProvider` supporting `'sse'`, `'websocket'`, and `'poll'` transports, auto-reconnection with exponential backoff, `Last-Event-ID` / `since` cursor catch-up, and micro-batch frame coalescing (`batchIntervalMs`).
  - Implement `RealtimeHub` and `IRealtimePubSubAdapter` (`CMemoryPubSubAdapter` default) for server-side tag broadcasting and delta replay.
  - Bridge `RealtimeProvider` with `RequestProviderRegistry` so tagged `RequestProvider` and `ADataProvider` instances receive live tag events (`insert`, `update`, `upsert`, `delete`, `batch`, `snapshot`, `invalidate`).
- [ ] **DataProvider Integration (`services/DataProvider/`)**:
  - Add `connectRealtime()` / `disconnectRealtime()` and `applyRealtimeEvent()` support on `ADataProvider` across Flat Client, Tree Client, Flat Server, and Tree Server providers.
  - Implement `CRealtimeDataProvider` extending `CAPIFlatClientDataProvider` (`ADataProvider`).
  - Support batch-by-batch socket ingestion (`type: 'batch'`) updating `isBatchLoading`, `batchProgress`, and `onBatchLoaded`.
  - Reactively modify in-memory (`allData` / `CMemoryCache`) and persistent (`CIndexedDBCache`) caches on incoming deltas.
- [ ] **Vue Composables & Auto-Imports (`@katlux/toolkit`)**:
  - Create `useRealtimeProvider()` composable with automatic `onScopeDispose` / `onUnmounted` cleanup.
  - Register `RealtimeProvider`, `RealtimeHub`, `CRealtimeDataProvider`, and `useRealtimeProvider` in `packages/katlux-toolkit/src/module.ts` and `global.d.ts`.
- [ ] **Connected UI Reactivity & Verification**:
  - Connected `KDatatable`, tree views, charts, and standalone non-DataProvider views update live without full page refresh.
  - Unit tests covering WebSocket, SSE, stateless cursor catch-up, batch-by-batch socket streaming, tag broadcasting via `RequestProviderRegistry`, and `Memory` / `IndexedDB` cache patching.
  - Showcase page under `/providers/data` (and `/providers/request`) demonstrating live tag-based multi-component sync (a mutation upserting data and live-updating a `KDatatable` + standalone KPI state simultaneously).

---

## 5. Verification
- Targeted unit tests: `npm run ai:test -- packages/katlux-providers/services/RequestProvider/RealtimeProvider.spec.ts` & `CRealtimeDataProvider.spec.ts`
- Showcase page: `/providers/data`
