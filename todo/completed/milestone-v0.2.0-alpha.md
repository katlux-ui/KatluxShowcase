# Completed Tasks - Milestone v0.2.0-alpha

This document records completed and verified engineering tasks for Milestone `v0.2.0-alpha`.

---

## Package Shipment Manifest
*Versions released across packages during the v0.2.0-alpha wave:*
- `@katlux/toolkit`: *(In development - targeted: v0.2.0-alpha.0)*
- `@katlux/providers`: *(In development - targeted: v0.2.0-alpha.0)*
- `@katlux/preset-modern`: *(Targeted: v0.2.0-alpha.0 / independent)*
- `@katlux/preset-dark`: *(Independent / maintenance)*
- `@katlux/block-ecommerce`: *(Independent)*
- `@katlux/block-charts`: *(Independent)*

---

## Completed Tasks

### [TASK-014] Server-Side Timerless Cache Eviction & Memory Safeguards
- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Completed Date**: 2026-09-15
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

---

### [TASK-005] KToast Queue with Configurable Placement & Timers
- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Completed Date**: 2026-09-20
- **Component / Package**: `@katlux/toolkit` / `KToast`, `useToast`
- **Assignee**: Antigravity Agent
- **Description**:
  Upgraded the standalone `KToast` component to support an imperative, global composable `useToast()` allowing programmatic triggering from anywhere in an application with multi-position anchoring, stacking animations, and pause-on-hover countdown timers.
- **Key Implementation Details**:
  - **Global Composable (`useToast()`)**: Singleton reactive toast queue with helper methods (`toast.success()`, `toast.error()`, `toast.warning()`, `toast.info()`, `toast.primary()`, `toast.danger()`, `toast.default()`), `toast.dismiss(id)`, `toast.clear(position?)`, and timer pause/resume.
  - **6 Screen Positions**: Anchors toasts to `top-right`, `top-left`, `top-center`, `bottom-right`, `bottom-left`, and `bottom-center`.
  - **Clean Stacking & Smooth Reordering**: `KToastContainer.vue` uses `<TransitionGroup name="k-toast-stack">` with `.k-toast-stack-move` smooth CSS translation when notifications are dismissed.
  - **Pause on Hover**: Hovering over any active toast freezes the countdown timer and preserves the remaining duration; moving the mouse away smoothly resumes the countdown until expiration.
  - **Zero-Boilerplate Auto-Mounting**: Toolkit client plugin (`toastPlugin.client.ts`) mounts `KToastContainer` automatically to `document.body`, requiring no manual template setup in consumer projects.
  - **Backward Compatibility**: Standalone `<KToast v-model="show" text="..." />` remains 100% functional with newly added `pauseOnHover` and `title` props.
- **Verification**:
  - Unit tests: `useToast.spec.ts` (6 tests), `KToast.logic.spec.ts` (3 tests), `KToastContainer.spec.ts` (3 tests).
  - Page tests: `tests/pages/components/toast.test.ts` (1 test).
  - Full test suite: 150/150 test files passed (629 tests).
  - Type check: `vue-tsc --noEmit` clean (0 errors).
  - Package build: `@katlux/toolkit` built cleanly.

---

### [TASK-012] Cache Architecture Refactor: CServerSessionCache & CBrowserSessionCache
- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-09-15
- **Component / Package**: `@katlux/providers` / Cache
- **Description**:
  Formalized the distinction between server-side session cache and client-side browser session cache with a clean break (no backward-compatible aliases).
- **Key Implementation Details**:
  - **`CServerSessionCache`** (new file): Renamed from `CSessionCache`. Fully server-only — all `window.sessionStorage` client paths removed. Retains session-isolated in-memory `Map` keyed by H3 event session ID, lazy TTL eviction, and bounded LRU (`MAX_SERVER_SESSIONS = 5000`). Never writes to SSR payload.
  - **`CBrowserSessionCache`** (new file): Client-only, backed by `window.sessionStorage` with `'bscache:'` prefix. Server-side `set()` writes exclusively to the SSR context payload for hydration transfer. On first client-side `get()` miss, promotes the entry from the SSR payload into `sessionStorage`. All other server-side methods are no-ops.
  - **`ECacheStrategy` enum**: Removed `Session`. Added `ServerSession` (maps to `CServerSessionCache`) and `BrowserSession` (maps to `CBrowserSessionCache`).
  - **`CacheProviderFactory`**: Updated `defaultLoaders` to register both new strategies.
  - **`index.ts`**: Exports updated — `CSessionCache` removed, `CServerSessionCache` and `CBrowserSessionCache` added.
  - **Consumer Migration**: All 10 server API files, 3 showcase pages, integration tests, and SSR isolation spec migrated from `CSessionCache` → `CServerSessionCache` and `ECacheStrategy.Session` → `ECacheStrategy.ServerSession`.
  - **`KATLUX_AI_REFERENCE.md`**: Cache strategy documentation updated.
- **New Test Files**:
  - `CServerSessionCache.spec.ts` (server isolation, lazy TTL eviction, `__no_session__` guard)
  - `CServerSessionCache.cleanup.spec.ts` (watermark eviction, cleanup)
  - `CBrowserSessionCache.spec.ts` (client roundtrip, TTL, SSR guard, hydration, factory integration)
- **Verification**:
  - Test command: `npm run test:unit`
  - Result: **90 test files, 449 tests — all passing.**

---

### [TASK-015] Calendar Prop Standardization (markedDays & definedDays)
- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Completed Date**: 2026-09-16
- **Component / Package**: `@katlux/toolkit` / `KDatePicker`, `KDateTimePicker`
- **Description**:
  Eliminated the redundant and unnecessarily long `calendarDefinedDays` and `calendarMarkedDays` props across `KDatePicker` and `KDateTimePicker` to unify naming directly with `KCalendar`'s concise `definedDays` and `markedDays`.
- **Key Implementation Details**:
  - Removed `calendarDefinedDays` and `calendarMarkedDays` from `KDatePickerProps` and `KDatePickerDefaultProps`.
  - Removed `calendarDefinedDays` and `calendarMarkedDays` from `KDateTimePickerProps` and `KDateTimePickerDefaultProps`.
  - Updated default presets (`KDatePicker.vue` and `KDateTimePicker.vue`) to bind `:definedDays` and `:markedDays` directly to `KCalendar`.
  - Removed legacy alias computeds and fallbacks.
  - **Consumer Migration**:
    - Replace `:calendarDefinedDays="..."` with `:definedDays="..."`
    - Replace `:calendarMarkedDays="..."` with `:markedDays="..."`
  - **Documentation & Showcase**:
    - Showcase documentation pages (`datepicker.vue`, `datetimepicker.vue`, `calendar.vue`, `getting-started.vue`) updated to use the concise prop names.
    - AI reference guide (`KATLUX_AI_REFERENCE.md`) and `CHANGELOG.md` updated.
- **Verification**:
  - Unit tests: 90/90 files passed (453 tests).
  - Showcase page tests: 40/40 files passed (51 tests).
  - Full package build (`npm run build:packages`): clean.

---

### [TASK-003] WAI-ARIA Keyboard Navigation & Accessibility Pass
- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-09-19
- **Component / Package**: `@katlux/toolkit` / Navigation & Overlays (`KCombobox`, `KModal`, `KTabs`, `KContextMenu`)
- **Assignee**: Antigravity Agent
- **Description**:
  Ensured full WCAG 2.1 AA keyboard accessibility across interactive components. Users can navigate lists, tabs, menus, and overlays using keyboard only with proper WAI-ARIA roles.
- **Key Implementation Details**:
  - **`KCombobox`**: `ArrowDown` / `ArrowUp` cyclic navigation, `Home` / `End` bounds, `Enter` selection, `Escape` closing, `aria-activedescendant` synced with item IDs.
  - **`KModal`**: Native HTML5 `<dialog>` top-layer focus trapping, `Escape` dismissal, `role="dialog"`, `aria-modal="true"`.
  - **`KTabs`**: WAI-ARIA tablist roving navigation (`role="tablist"`, `role="tab"`, `aria-selected`, roving `tabindex`), `ArrowRight` / `ArrowLeft` cyclic tab switching with active tab focus and smooth scroll into view, `Home` / `End` first/last navigation.
  - **`KContextMenu`**: `role="menu"`, `aria-orientation="vertical"`, initial focus on first item on open, `ArrowDown` / `ArrowUp` focus roving, `Home` / `End` boundary jumping, `Escape` and `Tab` dismissal.
  - **Automated A11y Suite**: `@axe-core/playwright` automated E2E test suite in `tests/e2e/accessibility.spec.ts` auditing core showcase views against WCAG 2.1 AA with zero critical violations.
- **Verification**:
  - Unit tests: `packages/katlux-toolkit/src/runtime/components/KTabs/KTabs.logic.spec.ts` passing.
  - Automated A11y E2E tests: `tests/e2e/accessibility.spec.ts`.

---
