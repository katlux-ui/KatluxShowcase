# Katlux Engineering Backlog

This backlog contains prioritized, actionable development tasks. Tasks are categorized by functional domain and tagged with priority (`P0` to `P3`) and target milestones.

---

## Quick Navigation
- [Component Enhancements (@katlux/toolkit)](#1-component-enhancements-katluxtoolkit)
- [Providers & Caching (@katlux/providers)](#2-providers--caching-katluxproviders)
- [Theming & Presets (@katlux/presets)](#3-theming--presets-katluxpresets)
- [Developer Experience & Showcase (@katlux/showcase)](#4-developer-experience--showcase)
- [Architecture & Framework Independence](#5-architecture--framework-independence)

---

## 1. Component Enhancements (`@katlux/toolkit`)

### [TASK-001] KTreeView Virtualization for Massive Hierarchies
- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: `@katlux/toolkit` / `KTreeView`
- **Assignee**: Unassigned
- **Description**:
  When rendering large organizational charts, filesystem trees, or taxonomic categories with 5,000+ nodes, the browser DOM becomes overwhelmed with deep `<ul><li>` structures. We need to project the expanded hierarchical tree into a flattened indexed array and apply a virtual window (similar to `KCombobox`) so that only the visible rows are mounted in the DOM.
- **Acceptance Criteria**:
  - [ ] Flatten visible (expanded) tree nodes into a virtual list with indentation levels preserved.
  - [ ] Mount only ~20-30 node elements in the DOM regardless of total nodes (tested up to 50,000 items).
  - [ ] Maintain expand/collapse animations and cascade-checkbox selection state.
  - [ ] Zero inline styles (use CSS custom properties for indentation `--tree-node-depth`).
- **Verification**:
  - Test command: `npm run test`
  - Showcase page: `/components/treeview`

---

### [TASK-002] Virtualization of All Paginated Components & Sticky Headers
- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: `@katlux/toolkit`, `@katlux/preset-modern`, `@katlux/block-ecommerce` (`KDatatable`, `KDataIterator`, `KProductList`, `KTreeView`)
- **Assignee**: Unassigned
- **Description**:
  Implement a unified, parametric virtual scrolling engine across all Katlux components that consume paginated datasets (`KDatatable`, `KDataIterator`, `KProductList`, `KTreeView`). 
  - **Parametric Opt-in**: Virtualization must be controlled via an explicit prop (`virtualScroll: boolean` / `:virtual-scroll="true"`), defaulting to `false`. When `false`, traditional paginated rendering and pagination controls remain active; when `true`, virtual DOM windowing and continuous/streaming scrolling engage.
  - **Cross-Preset Parity**: Must be implemented across **all presets with component templates** (`default` preset in `@katlux/toolkit` and `@katlux/preset-modern` with its own `KDatatable.vue`; `@katlux/preset-dark` is a pure CSS token preset and requires no template modifications) ensuring styling and behavior remain uniform across active presets.
  - For `KDatatable`, table headers stick to the top via CSS `position: sticky` while rows virtualize dynamically with custom row height calculations.
- **Acceptance Criteria**:
  - [ ] Add `virtualScroll: boolean` prop (default: `false`) to `KDatatable`, `KDataIterator`, `KProductList`, and `KTreeView`.
  - [ ] When `virtualScroll === false`, render traditional paginated layout with standard controls without virtualization overhead.
  - [ ] When `virtualScroll === true`, activate virtual windowing composable (`useVirtualScroll`), rendering only items currently within viewport.
  - [ ] Implement virtualization and sticky styling across presets with component templates (`default` and `@katlux/preset-modern`).
  - [ ] `KDatatable`: virtual table body with sticky `<thead>`, dynamic row height support, and continuous scroll threshold loading.
  - [ ] `KDataIterator`: virtualized container for arbitrary custom templates in list or card grid mode.
  - [ ] `KProductList`: virtualized catalog grid with smooth scrolling and responsive columns.
  - [ ] `KTreeView`: virtualized flat projection preserving hierarchy, indentation, and expand/collapse state.
  - [ ] Keyboard accessibility (`ArrowUp`/`ArrowDown`/`PageUp`/`PageDown`) maintained during virtual scrolling.
  - [ ] Zero inline styles (use CSS custom properties for positions and heights).
- **Verification**:
  - Test command: `npm run test:unit`
  - Showcase pages: `/components/datatable`, `/components/dataiterator`, `/ecommerce/product-list`, `/components/treeview`

---

### [TASK-003] WAI-ARIA Keyboard Navigation & Accessibility Pass
- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: `@katlux/toolkit` / Primitives (`KCombobox`, `KDropdown`, `KModal`)
- **Assignee**: Unassigned
- **Description**:
  Ensure full WCAG 2.1 AA keyboard accessibility across all interactive overlay components. Users should be able to navigate lists, select items, and dismiss overlays using keyboard only.
- **Acceptance Criteria**:
  - [ ] `KCombobox`: `ArrowDown` / `ArrowUp` moves active highlight; `Enter` selects highlighted item; `Escape` closes dropdown.
  - [ ] `KModal`: Focus trap inside dialog when open; `Tab` cycles within modal; `Escape` closes modal.
  - [ ] Appropriate ARIA attributes: `role="combobox"`, `aria-expanded`, `aria-activedescendant`, `aria-modal="true"`.
- **Verification**:
  - Manual keyboard testing & automated axe-core accessibility tests.

---

### [TASK-004] KDatePicker Range Selection Mode
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: `@katlux/toolkit` / `KDatePicker`, `KCalendar`
- **Assignee**: Unassigned
- **Description**:
  Allow users to select a start date and an end date with visual span highlighting between the two selected dates.
- **Acceptance Criteria**:
  - [ ] Add `range: boolean` prop to `KDatePicker`.
  - [ ] Emits array of two dates `[startDate, endDate]`.
  - [ ] Highlight range track in calendar popup with CSS tokens `--calendar-range-bg`.
  - [ ] Quick-select presets: "Today", "Yesterday", "Last 7 Days", "Last 30 Days", "This Month".
- **Verification**:
  - Showcase page: `/components/datepicker`

---

### [TASK-005] KToast Queue with Configurable Placement & Timers
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: `@katlux/toolkit` / `KToast`
- **Assignee**: Unassigned
- **Description**:
  Upgrade the standalone `KToast` component to support a global composable `useToast()` allowing programmatic triggering from anywhere in an application.
- **Acceptance Criteria**:
  - [ ] Composable: `const toast = useToast(); toast.success('Saved!', { duration: 3000, position: 'top-right' })`.
  - [ ] Multiple toasts stack cleanly with enter/leave animations.
  - [ ] Pause on hover option.
- **Verification**:
  - Showcase page: `/components/toast`

---

## 2. Providers & Caching (`@katlux/providers`)

### [TASK-006] WebSocket / SSE Real-time Reactive Provider
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v1.0.0-GA`
- **Component / Package**: `@katlux/providers`
- **Assignee**: Unassigned
- **Description**:
  Create a real-time data provider adapter that listens to Server-Sent Events (SSE) or a WebSocket stream and automatically dispatches granular updates (inserts, updates, deletes) into the existing cached dataset.
- **Acceptance Criteria**:
  - [ ] Extends `ADataProvider`.
  - [ ] Subscribes to events and reactively modifies the in-memory or indexedDB cache.
  - [ ] Connected datatables or lists update live without full page refresh.
- **Verification**:
  - Showcase page: `/providers/data`

---

### [TASK-007] Cache Eviction Strategies & Storage Quota Guard
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: `@katlux/providers` / Cache
- **Assignee**: Unassigned
- **Description**:
  Prevent `LocalStorage` or `IndexedDB` quota exceeded errors by implementing an LRU (Least Recently Used) cache eviction policy.
- **Acceptance Criteria**:
  - [ ] Configurable maximum cache size per provider instance.
  - [ ] Automatic eviction of oldest/least accessed entries when storage limit approaches 80%.
  - [ ] Graceful fallback to memory caching if storage write fails.
- **Verification**:
  - Unit tests in `packages/providers`

---

### [TASK-012] Cache Architecture Refactor: ServerSessionCache vs BrowserSessionCache
- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: `@katlux/providers` / Cache
- **Assignee**: Unassigned
- **Description**:
  Formalize the distinction between server-side session cache and client-side browser session cache:
  - **ServerSessionCache**: Rename existing `CSessionCache` to `CServerSessionCache` (keeping `CSessionCache` as a backward-compatible alias). Confirmed as an intentional server-side in-memory cache for stateful Node.js servers, isolated per session ID (PHP-style session cache). Never hydrated into client bundles/HTML.
  - **BrowserSessionCache**: Introduce a dedicated `CBrowserSessionCache` wrapping `window.sessionStorage` for client-side tab lifetime storage. When initiated during SSR, supports seamless hydration into client `sessionStorage` via the SSR payload.
- **Acceptance Criteria**:
  - [ ] Implement `CServerSessionCache` with strict server-only boundaries (zero client hydration, session-isolated memory map on Node.js).
  - [ ] Implement `CBrowserSessionCache` backed by `window.sessionStorage` with payload hydration support on initial mount.
  - [ ] Update `ECacheStrategy` enum to include `ServerSession` and `BrowserSession` (with legacy `Session` mapped to `ServerSession`).
  - [ ] Add unit test suites verifying isolation, client/server boundaries, and hydration behavior.
- **Verification**:
  - Test command: `npm run test:unit`

---

### [TASK-013] Server-Side Distributed Cache Integrations (Redis, Key-Value DB, Nitro Unstorage)
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v1.0.0-GA`
- **Component / Package**: `@katlux/providers` / Cache
- **Assignee**: Unassigned
- **Description**:
  Investigate and implement adapters for popular industry-standard distributed cache engines to enable horizontal scaling across stateless containers and serverless clusters:
  - **Redis / Dragonfly**: Subclass `ACacheProvider` with Redis driver (e.g. `ioredis` or HTTP-based Upstash Redis for serverless/Cloudflare Workers).
  - **Database Key-Value Store**: Generic SQL/NoSQL table driver (PostgreSQL, MySQL, SQLite, MongoDB) or ORM adapter (Prisma/Drizzle/Kysely).
  - **Nitro Unstorage Integration**: Native bridge connecting Katlux `ACacheProvider` to Nuxt Nitro's built-in `unstorage` drivers (filesystem, memory, redis, cloudflare-kv, vercel-kv, http).
- **Acceptance Criteria**:
  - [ ] Research and document API ergonomics and connection pooling for distributed cache providers.
  - [ ] Implement `CRedisCache` with TTL, prefix namespaces, and graceful fallback on connection drop.
  - [ ] Implement `CUnstorageCache` mapping to Nitro storage mount points (`useStorage()`).
  - [ ] Verify multi-node cache coherence without process-local state.
- **Verification**:
  - Integration test suite with Redis testcontainer or mock server.

---

### [TASK-014] Server-Side Timerless Cache Eviction & Memory Safeguards
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: `@katlux/providers` / `CServerSessionCache`, `CApplicationCache`
- **Assignee**: Unassigned
- **Description**:
  Eliminate unmanaged background `setInterval` timers on the server in `CServerSessionCache`. Perpetual server-side timers risk process shutdown delays, race conditions during tests, and failure in serverless isolates.
  Replace active interval timers with passive/lazy eviction strategies:
  - **Lazy Eviction on Read**: Check TTL on `get()` and evict stale entries on-demand.
  - **Watermark & Bounded Map**: When total sessions or keys exceed a defined threshold (e.g. 10,000 sessions), purge expired entries or evict LRU entries synchronously during `set()`.
  - **Configurable Opt-In Timer**: Allow server administrators to explicitly enable a background sweep worker if desired, rather than starting an automatic interval by default.
- **Acceptance Criteria**:
  - [ ] Remove hardcoded default `setInterval` on server startup in `CServerSessionCache`.
  - [ ] Implement lazy TTL eviction during `.get()`.
  - [ ] Cap maximum sessions and keys in server memory with bounded LRU eviction to prevent unbounded RAM growth.
- **Verification**:
  - Test command: `npm run test:unit`

---

## 3. Theming & Presets (`@katlux/presets`)

### [TASK-008] Preset Visual Playground & Live Token Export
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: `@katlux/presets` & `@katlux/showcase`
- **Assignee**: Unassigned
- **Description**:
  Add an interactive token customizer to the showcase where designers can tweak colors, spacing, and border radii in real time, view live component reactions, and export the resulting CSS variables or JSON preset definition.
- **Acceptance Criteria**:
  - [ ] Interactive color pickers and sliders bound to `:root` CSS variables.
  - [ ] "Export Preset" button generating ready-to-use TypeScript/CSS code.
- **Verification**:
  - Showcase page: `/presetting/styling/tokens`

---

## 4. Developer Experience & Showcase

### [TASK-009] Automated BDD Test Runner for `docs/features/`
- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: Entire Repository
- **Assignee**: Unassigned
- **Description**:
  Set up Playwright-BDD in the repository to automatically bind the `.feature` files in `docs/features/` to step definitions and run them as automated regression tests in GitHub Actions CI.
- **Acceptance Criteria**:
  - [ ] Install and configure `@playwright/test` and `playwright-bdd`.
  - [ ] Implement core step definitions (`Given the user navigates to "..."`, `When the user clicks "..."`, `Then the page title should display "..."`).
  - [ ] Run `npm run test:e2e` in CI pipeline.
- **Verification**:
  - Command: `npx bddgen && npx playwright test`

---

### [TASK-010] Comprehensive Edge-Case & Worst-Case Scenario Test Suite Expansion
- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: All Packages (`@katlux/toolkit`, `@katlux/providers`, `@katlux/block-charts`, `@katlux/block-ecommerce`, `@katlux/presets`)
- **Assignee**: Unassigned
- **Description**:
  Significantly enhance the automated test coverage across all packages beyond basic "happy path" fixtures. Design and execute dedicated edge-case, boundary-value, and worst-case stress tests covering network interruptions, malformed/poisoned data payloads, asynchronous race conditions, lifecycle unmounts during active promises, extreme inputs, and storage quota overflows.
- **Acceptance Criteria**:
  - [ ] **Data Providers & Network Failures**:
    - Simulate abrupt network disconnects, server timeout errors (500, 502, 504), and unparseable/truncated JSON payloads.
    - Out-of-order responses and concurrent filter/sort modifications to verify `AbortController` cancellation and sequence guards.
    - Extreme boundary datasets: empty payloads (0 rows), 1-million row ingestion, single-item edge cases, and missing required record IDs.
  - [ ] **Cache & Storage Quota Overflows**:
    - Simulate `QuotaExceededError` in LocalStorage and IndexedDB, verifying automatic graceful fallback to Memory caching without unhandled crashes.
    - Resilient recovery when cache stores contain corrupt, expired, or tampered serialized state.
  - [ ] **UI Component & Form Worst Cases**:
    - Rapid asynchronous toggling and immediate component unmount while async requests or animations are in-flight (ensuring zero memory leaks or dangling event listeners).
    - Circular/cyclical hierarchical data in `KTree` and `KTreeView` (ensuring DFS traversal terminates safely).
    - Extreme text inputs: Unicode surrogates, emoji sequences, XSS vector strings, and 100,000+ character strings in `KTextbox`, `KTextarea`, and `KCombobox`.
    - Invalid, NaN, leap year, and negative timestamp dates in `KDatePicker` and `KCalendar`.
  - [ ] **Chart Robustness**:
    - Handle zero-length data arrays, NaN/Infinity/null numeric values, all-negative values, and flat zero-variance datasets without division-by-zero errors.
    - Handle canvas resizing to 0x0 dimensions (e.g. tabs mounted in hidden containers) and unmounting during `requestAnimationFrame` loops.
- **Verification**:
  - Test command: `npm run test:unit`

---

## 5. Architecture & Framework Independence

### [TASK-011] Investigation: Standalone Vue 3 Support Without Nuxt (CSR-Only, No SSR)
- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.3.0`
- **Component / Package**: `@katlux/toolkit`, `@katlux/presets`, `@katlux/block-*`
- **Assignee**: Unassigned
- **Description**:
  Investigate and document the architectural requirements for enabling Katlux UI components to function in standalone Vue 3 applications (e.g. Vite SPA, CSR-only) without requiring Nuxt 3, `#app` aliases, `#imports`, or Nitro server dependencies. 
- **Acceptance Criteria**:
  - [ ] Audit all Nuxt-specific dependencies in `@katlux/toolkit`: `#app` imports (`useNuxtApp`, `useAppConfig`, `useRuntimeConfig`), template/preset resolvers, and auto-imported composables.
  - [ ] Prototype a lightweight shim / pure Vue plugin for non-Nuxt runtimes to provide preset resolution and configuration without Nuxt container injection.
  - [ ] Evaluate template compilation: investigate compatibility of Pug templates in standard Vite + `@vitejs/plugin-vue` pipelines.
  - [ ] Document technical strategy, packaging path (e.g. `@katlux/vue` or dual-entry export), and necessary refactorings in a comprehensive RFC.
- **Verification**:
  - Feasibility RFC document in `docs/` and minimal Vite + Vue 3 test fixture.
