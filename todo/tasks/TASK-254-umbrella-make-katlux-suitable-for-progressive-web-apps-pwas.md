# [TASK-254] Umbrella: Make Katlux suitable for Progressive Web Apps (PWAs)

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit`, `@katlux/providers`
- **Type**: `Feature`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-14T23:53:04.829Z
- **Updated**: 2026-12-22

---

## 1. Objective

While Katlux includes `RequestQueue` and `CIndexedDBCache`, it lacks dedicated PWA capabilities and compatibility guarantees: persistent storage / quota-eviction handling, Service Worker Background Sync integration, SSR-safe install/update/network lifecycle composables, offline app-shell hydration resilience, and verified Nuxt PWA / Workbox guidance.

---

## 2. Scope & Requirements

- `@katlux/providers`: storage persistence & quota resilience, Background Sync API bridge, and zero-trust E2EE cold-start offline behavior
- `@katlux/toolkit`: SSR-safe PWA lifecycle composables, offline-resilient UI defaults & i18n keys, and Nuxt PWA / Workbox integration documentation

---

## 3. Notes

Umbrella tracker for making Katlux PWA-ready. Related to TASK-253 (Parametric Automatic Offline Sync) and TASK-006 (WebSocket/SSE Real-time Provider), but intentionally independent so core PWA capabilities (storage persistence, Service Worker Background Sync hook, install/update/network composables, and Nuxt PWA / Workbox compatibility) are not blocked by WebSockets. Integrates seamlessly with TASK-253 when automatic offline sync is enabled.

---

## 4. Subtasks

- [ ] **TASK-254-01**: Add SSR-safe PWA lifecycle composables, offline UI resilience, and Nuxt PWA/Workbox guide in @katlux/toolkit (`[ ] TODO`)
- [ ] **TASK-254-02**: Add PWA persistent storage, quota resilience, and cold-start E2EE cache handling in CacheProvider (`[ ] TODO`)
- [ ] **TASK-254-03**: Add Service Worker Background Sync bridge and multi-tab queue sync in RequestQueue (`[ ] TODO`)

---

## 5. Acceptance Criteria

- [ ] `@katlux/providers` supports `navigator.storage.persist()` / quota-exceeded resilience in `KatluxIndexedDB` and `CIndexedDBCache`, a Service Worker Background Sync trigger bridge for `RequestQueue`, and zero-trust E2EE offline cold-start handling
- [ ] `@katlux/toolkit` provides SSR-safe `useNetworkStatus` and `usePwaStatus` composables (online/offline, `beforeinstallprompt`, SW update detection) and offline-resilient component behavior with i18n keys
- [ ] Verified compatibility and documented recipe for Nuxt PWA / Workbox (app-shell caching, preset CSS, and asset caching without breaking runtime preset switching or E2EE)
- [ ] Unit/integration tests, showcase docs, MCP manifests, and AI skills updated with `npm run ai:test` and `npm run ai:check` passing
