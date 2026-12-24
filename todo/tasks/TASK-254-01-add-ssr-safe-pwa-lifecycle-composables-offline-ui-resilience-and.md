# [TASK-254-01] Add SSR-safe PWA lifecycle composables, offline UI resilience, and Nuxt PWA/Workbox guide in @katlux/toolkit

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` (`composables/**`)
- **Type**: `Feature`
- **Parent Task**: `TASK-254`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-14T23:53:11.660Z
- **Updated**: 2026-12-22

---

## 1. Objective

Katlux lacks SSR-safe PWA lifecycle composables (`useNetworkStatus`, `usePwaStatus`), verified offline app-shell behavior across toolkit components, and Nuxt PWA / Workbox configuration guidance for preset CSS and runtime theming.

---

## 2. Scope & Requirements

- Implement `useNetworkStatus` and `usePwaStatus` composables in `@katlux/toolkit` with i18n strings and SSR guards
- Verify offline app-shell component behavior and update showcase docs, MCP manifests (`npm --workspace=@katlux/mcp-helper run build:manifests`), and AI skills

---

## 3. Notes

Independent of TASK-006 and TASK-253; pairs with `useOfflineSync` (TASK-253-03) when automatic sync is enabled.

---

## 4. Acceptance Criteria

- [ ] Add SSR-safe `useNetworkStatus` and `usePwaStatus` composables in `@katlux/toolkit` tracking `navigator.onLine`, `beforeinstallprompt` install flow, and Service Worker registration/update readiness
- [ ] Audit and harden `@katlux/toolkit` components/composables for offline app-shell hydration (graceful offline empty/error states, no uncaught `window`/`navigator` errors, i18n keys for offline/update prompts)
- [ ] Document Nuxt PWA / Workbox integration (caching preset CSS, icons, and API fallback rules alongside runtime preset switching) and update showcase docs, MCP manifests, and skills
- [ ] Unit tests cover SSR safety, install/update state transitions, and offline resilience with `npm run ai:test` and `npm run ai:check` passing
