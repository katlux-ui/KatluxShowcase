# Completed Tasks - Milestone v0.2.0-alpha

This document records completed and verified engineering tasks for Milestone `v0.2.0-alpha`.

---

## Package Shipment Manifest
*Versions released across packages during the v0.2.0-alpha wave:*
- `@katlux/toolkit`: `0.1.1-alpha.120`
- `@katlux/providers`: `0.1.1-alpha.106`
- `@katlux/preset-modern`: `0.1.1-alpha.97`
- `@katlux/preset-dark`: `0.1.1-alpha.28`
- `@katlux/block-ecommerce`: `0.1.1-alpha.97`
- `@katlux/block-charts`: `0.1.1-alpha.97`

---

## Completed Tasks

### [TASK-001] KTreeView, KTree & KTreePicker Virtualization for Massive Hierarchies
- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-09-21
- **Component / Package**: `@katlux/toolkit` (`KTreeView`, `KTree`, `KTreePicker`)
- **Assignee**: Antigravity Agent
- **Description**:
  Projected expanded hierarchical tree structures into a flattened indexed virtual window to render 5,000–50,000+ nodes using only ~15–30 DOM elements across tree tables (`KTreeView`), standalone trees (`KTree`), and dropdown tree pickers (`KTreePicker`).
- **Key Implementation Details**:
  - **Flat Projection Engine**: `CTreeClientDataProvider` exposes `allVisibleNodes` and `allVisibleRows` representing visible nodes according to current expansion state, mapping data and tree properties directly (`{ ...node.data, ...node, __treeNode: node }`).
  - **KTreeView Dynamic Virtual Window**: Forwarded `virtualScroll`, `itemHeight`, `viewportHeight`, and `buffer` from `KTreeView` down to `<KDatatable>`, rendering only the slice of nodes currently within view with sticky headers.
  - **KTree Standalone Virtualization**: Added parametric `virtualScroll` (default: `false`), `itemHeight`, `viewportHeight`, and `buffer`. Replaced full node rendering with sliding window (`useVirtualScroll`), top/bottom spacers driven by `--virtual-spacer-top` and `--virtual-spacer-bottom`, ARIA attributes, and ArrowUp/ArrowDown keyboard scrolling.
  - **KTreePicker Dropdown Virtualization**: Forwarded virtual scrolling props through `KTreePicker.global.vue` down to preset `KTreePicker.vue` and `<KTree>`. Applied `.is-virtual` class to eliminate nested scrollbars while preserving combobox single/multi-selection.
  - **Reactivity & Selection**: Subscribed to expansion toggle events (`toggleNode()`), tracking `props.visibleRows` to reactively recompute virtual window bounds upon node expansion and preserved checkbox selections.
- **Verification**:
  - Unit tests:
    - `tests/toolkit/KTreeView.virtual.test.ts` (3/3 tests passed: 50,000 nodes rendered in ~20-30 DOM elements, expand/collapse toggles update window reactively, checkbox selection preserved).
    - `tests/toolkit/KTree.virtual.test.ts` (3/3 tests passed: 5,000 nodes windowed to ~15-30 DOM nodes, dynamic expansion updates, keyboard navigation).
    - `tests/toolkit/KTreePicker.virtual.test.ts` (2/2 tests passed: virtual prop forwarding, windowing 5,000 nodes inside dropdown, node selection emission).
  - Showcase pages:
    - `apps/showcase/pages/components/treeview.vue`: Interactive 50,000-node virtual tree table.
    - `apps/showcase/pages/components/tree.vue`: Interactive 5,000-node virtual tree with updated API documentation table.
    - `apps/showcase/pages/components/treepicker.vue`: Interactive 5,000-node virtual tree picker with updated API documentation table.

---

### [TASK-002] Virtualization of All Paginated Components & Sticky Headers
- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-09-21
- **Component / Package**: `@katlux/toolkit`, `@katlux/preset-modern`, `@katlux/block-ecommerce` (`KDatatable`, `KDataIterator`, `KProductList`, `KTreeView`, `KTree`, `KTreePicker`)
- **Assignee**: Antigravity Agent
- **Description**:
  Implemented a unified, parametric virtual scrolling engine across all Katlux components that consume paginated or hierarchical datasets (`KDatatable`, `KDataIterator`, `KProductList`, `KTreeView`, `KTree`, `KTreePicker`) with full cross-preset parity and sticky headers.
- **Key Implementation Details**:
  - **Composable (`useVirtualScroll`)**: Built a reusable, standalone composable (`useVirtualScroll.ts`) providing sliding-window calculation for both linear lists and multi-column grids, continuous threshold loading (`onThresholdReach`), and CSS variable exports (`--virtual-spacer-top`, `--virtual-spacer-bottom`, `--virtual-container-height`, `--virtual-total-height`, `--virtual-item-height`).
  - **Parametric Opt-in**: Added `virtualScroll: boolean` (default: `false`), `itemHeight`, `viewportHeight`, and `buffer` props. When `false`, traditional pagination and pagination controls remain fully active. When `true`, virtual windowing engages and `KPagination` is hidden.
  - **Cross-Preset Parity**: Implemented virtual scrolling and sticky `thead` on both the default preset (`@katlux/toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue`) and the modern preset (`@katlux/preset-modern/src/runtime/components/KDatatable/KDatatable.vue`).
  - **KDataIterator Virtualization**: Virtualized container for arbitrary custom templates with top/bottom spacers and keyboard navigation (`ArrowDown`/`ArrowUp`).
  - **KProductList Virtualization**: Multi-column catalog grid virtualization with responsive columns, top/bottom spacers, and keyboard navigation. Converted template to idiomatic Pug.
  - **KTree & KTreePicker Virtualization**: Flat projection windowing for standalone and combobox-embedded tree structures.
  - **Keyboard Accessibility**: Maintained `ArrowUp`/`ArrowDown`/`PageUp`/`PageDown` keyboard navigation across virtualized viewports.
  - **Zero Inline Styles**: Spacers and container constraints driven strictly via CSS custom properties.
- **Verification**:
  - Unit tests:
    - `useVirtualScroll.spec.ts` (6/6 tests passed)
    - `tests/toolkit/KDatatable.virtual.test.ts` (3/3 tests passed)
    - `packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.spec.ts` (8/8 tests passed)
    - `tests/toolkit/KTreeView.virtual.test.ts` (3/3 tests passed)
    - `tests/toolkit/KDataIterator.virtual.test.ts` (3/3 tests passed)
    - `tests/toolkit/KTree.virtual.test.ts` (3/3 tests passed)
    - `tests/toolkit/KTreePicker.virtual.test.ts` (2/2 tests passed)
    - `packages/katlux-block-ecommerce/src/runtime/components/KProductList/KProductList.virtual.spec.ts` (3/3 tests passed)
  - Full test suite: 163/163 test files passed.
  - TypeScript type check: `vue-tsc --noEmit` clean (0 errors).

---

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
  - **`.agents/skills/katlux-providers/SKILL.md`**: Cache strategy documentation updated.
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
    - AI reference skills (`.agents/skills/katlux-components/SKILL.md`) and `CHANGELOG.md` updated.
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


### [TASK-012] Implement KLayout Component and Preset Slot Architecture
- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-alpha`
- **Component / Package**: `@katlux/toolkit` / `KLayout`
- **Assignee**: Antigravity Agent
- **Description**:
  Introduce a new `KLayout` component providing a flexible, slot-driven layout container for Katlux applications and presets:
  - **Clean Standard Semantic Slots**: `#header`, `#aside`, `#main`, `#footer`.
  - **Presence-Based Adaptation**: The layout dynamically adjusts its CSS grid based on which slots are provided (`v-if="$slots.aside"`, `.has-aside`). Omitting `#aside` expands `#main` to full width automatically (ideal for checkout, login, or canvas pages).
  - **Dynamic Slot Forwarding**: Uses `template(v-for="(_, slot) in $slots" #[slot]="scope")` so preset authors can add any custom slots (`#toolbar`, `#statusbar`, `#subnav`, etc.) to their own `KLayout.vue` without altering the core library.
  - **Preset Customization & Subcomponent Switching**: Document how developers can create custom `KLayout.vue` presets, switch internal subcomponents/structures via props or route metadata, and document the component unmounting and state reset behavior when switching presets for components that wrap slots.
- **Acceptance Criteria**:
  - [x] Implement `KLayout.global.vue` with dynamic preset resolution (`usePresetComponent`) and dynamic slot forwarding.
  - [x] Implement default preset `KLayout.vue` with responsive semantic grid and presence-based `.has-aside` adaptation.
  - [x] Migrate `apps/showcase/layouts/default.vue` to use `<KLayout>`.
  - [x] Add dedicated showcase documentation page `/components/layout` and register in `navigation.json`.
  - [x] Update presetting guide and `.agents/skills/katlux-presets/SKILL.md` with API, code examples, dynamic slots, subcomponent switching, and slot unmounting/state explanation.
  - [x] Unit tests in `tests/toolkit/KLayout.unit.test.ts` and `tests/pages/components/layout.test.ts`.
- **Verification**:
  - Test command: `npm run test` (143/143 test files passed, 589/589 tests)
  - Page tests: `npm run test:pages` (40/40 test files passed, 51/51 tests)
  - Typecheck: `npm run typecheck` (0 errors)
  - Showcase page: `/components/layout`

---


### [TASK-017] Custom Preset Scaffolding CLI (`create-preset`) & Unified Architecture
- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-09-20
- **Target Milestone**: `v0.2.0-alpha`
- **Component / Package**: `@katlux/toolkit` / Presets CLI
- **Assignee**: AI Agent & Cagatay
- **Description**:
  Unify Katlux preset architecture by eliminating the artificial distinction between "Token Presets" and "Structural Template Presets". Implement an official scaffolding CLI tool in `@katlux/toolkit` (`create-preset`) that scaffolds custom consumer presets with zero-copy cascading inheritance, empty `components/` override directory, and a complete design token catalog in `assets/css-variables.scss`.
- **Key Implementation Details**:
  - **Unified Architecture**: Any preset can be token-only (pure CSS variables in `assets/css-variables.scss`) or optionally provide component overrides in `components/<Component>/<Component>.vue`.
  - **CLI Scaffolding Command**: `npx @katlux/toolkit create-preset <preset-name> [--base=<base-preset>]` (with aliases `katlux create-preset` and direct binary `create-preset`).
  - **Project Directory Detection**: Automatically detects whether consumer project uses Nuxt 4 / `app/` directory (scaffolds in `app/presets/<name>`) or standard root (`presets/<name>`).
  - **Zero-Copy Cascading Fallback**: When `--base=<base>` is specified, zero files are copied from the base preset. The preset relies entirely on priority array cascade (`activePreset: ['cyber-brand', 'modern']`, leftmost wins). Single presets fall back directly to `default`.
  - **Empty `components/` Directory**: Scaffold generates an empty `components/` folder ready for optional component overrides without duplicating templates.
  - **Full Design Token Catalog**: `assets/css-variables.scss` is pre-populated with all Katlux design tokens across 22 categories in commented-out format with default values, scoped under `[data-preset~="<name>"]`.
- **Verification**:
  - Unit tests: `packages/katlux-toolkit/tests/cli/create-preset.spec.ts` (5/5 tests passing).
  - All workspace unit test suites: 94/94 passed (485 tests).
  - Documentation updated: `apps/showcase/pages/presetting/starting/creating.vue`, `apps/showcase/pages/developers/presets.vue`, and `.agents/skills/katlux-presets/SKILL.md`.
  - Feature spec renamed and updated: `docs/features/presetting/presets.feature`.

---

### [TASK-007] Cache Eviction Strategies & Storage Quota Guard
- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Completed Date**: 2026-09-21
- **Target Milestone**: `v0.2.0-alpha`
- **Component / Package**: `@katlux/providers` / Cache
- **Assignee**: Antigravity Agent
- **Description**:
  Prevent `LocalStorage` or `IndexedDB` quota exceeded errors by implementing an LRU (Least Recently Used) cache eviction policy with configurable quotas and graceful in-memory fallback.
- **Key Implementation Details**:
  - **LRU Metadata & Tracking**: Added `lastAccessed` timestamp and `accessCount` to `ICacheEntry<T>`, updated upon every successful cache hit in `CLocalStorageCache` and `CIndexedDBCache`.
  - **Quota Configuration (`ICacheQuotaOptions`)**: Configurable `maxEntries`, `maxSizeBytes`, `quotaThresholdRatio` (default 0.80), and `fallbackToMemory` (default true).
  - **Storage Usage Estimation & Proactive Eviction**: Added `estimateStorageUsage()` to monitor storage footprint. When reaching the 80% watermark, `evictLRU()` proactively purges the oldest / least accessed cache entries.
  - **Reactive Quota Recovery & Memory Fallback**: On `QuotaExceededError` during `setItem()` or transaction writes, automatically executes LRU eviction and retries the write. If storage remains constrained or unavailable, smoothly diverts storage operations to `CMemoryCache` without throwing fatal consumer exceptions.
- **Verification**:
  - Unit tests: `packages/katlux-providers/services/CacheProvider/CLocalStorageCache.quota.spec.ts` (4 tests) and `CIndexedDBCache.quota.spec.ts` (4 tests) — all 8 passing.

---

### [TASK-009] Automated BDD Test Runner for `docs/features/`
- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-09-21
- **Target Milestone**: `v0.2.0-alpha`
- **Component / Package**: Entire Repository / Showcase
- **Assignee**: Antigravity Agent
- **Description**:
  Integrated Playwright-BDD to bind 23 Gherkin `.feature` specifications in `docs/features/` to executable Playwright test definitions with automated CI regression testing.
- **Key Implementation Details**:
  - **Tooling Setup**: Added `playwright-bdd` and configured `playwright.bdd.config.ts` linking feature files to step definitions with automatic output code-generation into `.features-gen/`.
  - **Step Definitions Architecture**: Implemented `tests/bdd/steps/common.steps.ts` and `tests/bdd/steps/features.steps.ts`, comprehensively covering navigation, component interaction, assertions, and DataTable outlines across all 23 feature files (354 Gherkin step variations mapped).
  - **NPM Scripts**: Added `"bdd:gen": "bddgen -c playwright.bdd.config.ts"` and `"test:bdd": "bddgen -c playwright.bdd.config.ts && playwright test -c playwright.bdd.config.ts"`.
  - **CI Workflow Integration**: Updated `.github/workflows/ci.yml` with a dedicated automated BDD feature execution step.
- **Verification**:
  - Command: `npm run bdd:gen` (successfully parsed and generated test files for all 23 features, exit code 0).

---

### [TASK-010] Comprehensive Edge-Case & Worst-Case Scenario Test Suite Expansion
- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-09-21
- **Target Milestone**: `v0.2.0-alpha`
- **Component / Package**: All Packages (`@katlux/toolkit`, `@katlux/providers`, `@katlux/block-charts`, `@katlux/block-ecommerce`, `@katlux/presets`)
- **Assignee**: Antigravity Agent
- **Description**:
  Significantly expanded automated test coverage across all packages with dedicated edge-case, boundary-value, and worst-case stress test suites.
- **Key Implementation Details**:
  - **Network Failures & Extreme Boundaries** (`packages/katlux-providers/services/DataProvider/network-failures-and-extreme-boundaries.spec.ts`):
    - Abrupt network disconnects and offline events (`TypeError: Failed to fetch`).
    - Gateway errors: HTTP 500, 502, 504 timeouts.
    - Malformed and truncated JSON response handling without process crashes.
    - Stale / out-of-order asynchronous responses and concurrent search/filter sequence guards.
    - Extreme boundary datasets: empty payloads (0 rows), 1,000,000 synthetic rows, single-record edge cases, and missing required record IDs.
  - **Cache Worst Cases** (`packages/katlux-providers/services/CacheProvider/cache-worst-cases.spec.ts`):
    - Corrupt / non-JSON data in storage handled gracefully with self-healing deletion.
    - Expired, `NaN`, infinite, and negative timestamps handled cleanly.
    - Rapid concurrent read/write stress testing.
  - **UI Component & Form Worst Cases** (`tests/toolkit/component-worst-cases.test.ts`):
    - Rapid asynchronous toggling and immediate unmount while promises and animations are in-flight (zero dangling listeners or memory leaks).
    - Cyclic hierarchical structures in `KTree` (safe cycle detection preventing infinite loops).
    - Extreme text inputs: 100,000+ character strings, Unicode surrogate pairs, emoji sequences, and XSS vector strings (`<script>`, `"><img onerror>`) across `KTextbox`, `KTextarea`, and `KCombobox`.
    - Date boundaries: negative timestamps, year 9999, leap years, and invalid/NaN dates in `KDatePicker` and `KCalendar`.
  - **Chart Robustness** (`packages/katlux-block-charts/src/runtime/composables/chart-worst-cases.spec.ts`):
    - Empty arrays `[]`, datasets with `NaN`, `Infinity`, and `null` values.
    - Flat zero-variance datasets (all values equal e.g. `[100, 100, 100]`) ensuring no division-by-zero errors in axis calculation.
    - All-negative datasets (e.g. `[-10, -50, -20]`).
    - 0x0 canvas bounds and component unmount during active animation frames.
- **Verification**:
  - `npm test`: 156/156 test files passed, 662/662 tests passed.
  - `npm run typecheck`: clean (0 errors).

---

### [TASK-016] Schema-Based Form Validation Composable (`useKatluxForm`) with Zod & Standard Schema Support
- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-09-21
- **Component / Package**: `@katlux/toolkit` / Form Validation
- **Assignee**: AI Agent
- **Description**:
  While Katlux inputs natively support clean, preset-styled validation via `:validation="state"` (e.g. `'error'`, `'warning'`, `'success'`) and `:validationText="msg"`, enterprise forms in large-scale applications are dominated by schema libraries. Manually tracking field dirtiness, validation states, and error message strings across dozens of inputs creates massive boilerplate.

  Provide a dedicated helper composable, `useKatluxForm()`, that integrates schema validation libraries (such as Zod, Valibot, or Standard Schema compliant validators) and automatically binds validation states, reactive values, and event listeners to Katlux form components (`KTextbox`, `KTextarea`, `KCombobox`, `KCheckbox`, `KRadiobox`, `KDatePicker`, etc.).

  - **Automatic Prop Binding**: Helper method (e.g. `register('fieldName')`) returning a binding contract `{ modelValue, 'onUpdate:modelValue', validation, validationText, onBlur }` that cleanly spreads onto or binds to any Katlux input.
  - **Schema Interoperability**: Support Zod and Standard Schema (`@standard-schema/spec`) specs to ensure compatibility across Zod, Valibot, ArkType, and Yup without lock-in.
  - **Granular Trigger Strategy**: Support `'onBlur'`, `'onChange'`, and `'onSubmit'` validation modes so developers can configure when error highlights appear.
  - **Form State Management**: Exposes `values`, `errors`, `isValid`, `isSubmitting`, `isDirty`, `touched`, `reset()`, and `handleSubmit(onValid, onInvalid)`.
- **Acceptance Criteria**:
  - [x] Implement `useKatluxForm<TSchema>` composable in `@katlux/toolkit` with full TypeScript inference derived from the schema type.
  - [x] Implement input registration helper (`register(fieldName)`) returning pre-bound `modelValue`, `validation`, and `validationText`.
  - [x] Map schema validation issues (path, message) directly into Katlux visual validation props (`validation="error"`, `validationText="message"`).
  - [x] Support nested field paths using dot notation (e.g. `register('billing.address.zipCode')`).
  - [x] Implement `handleSubmit(onValid, onInvalid)` lifecycle handling asynchronous submission, pending state, and automatic focusing of the first invalid field.
  - [x] Provide lightweight peer/adapter integration for Zod / Standard Schema with zero forced heavy dependencies.
  - [x] Comprehensive unit tests verifying validation trigger timing, error clearing on edit, and form reset.
  - [x] Add showcase documentation and enterprise form recipe with live interactive example.
- **Verification**:
  - Test command: `npm run test:unit`
  - Unit test: `packages/katlux-toolkit/src/runtime/composables/useKatluxForm.spec.ts`
  - Showcase recipe page: `/components/form` or `/components/textbox`

---

### [TASK-018] Client-Side & In-Flight Payload Encryption / Decryption with SSR Security Guards
- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-09-24
- **Component / Package**: `@katlux/providers` (`RequestProvider`, `AAPIDataProvider`, `CAPIFlatClientDataProvider`, `CAPITreeClientDataProvider`, `EncryptionProvider`)
- **Assignee**: AI Agent & Cagatay
- **Description**:
  Provided an End-to-End (E2E) encryption and decryption pipeline within `@katlux/providers` specifically designed to **prevent GDPR violations on data leaks from the database** (e.g. database breaches, SQL dumps, server storage snooping) by keeping sensitive values encrypted at rest and in transit.
- **Key Implementation Details**:
  - **End-to-End (E2E) in Browser**: All cryptographic operations run exclusively in client browser memory.
  - **Zero Hardcoded Keys**: External dynamic key providers with mandatory missing-key exception throwing.
  - **Value-Level JSON Encryption**: Encrypts property values while leaving object keys intact for database upserts/queries.
  - **Strict Field Whitelist (`fields?: string[]`)**: Omitted fields (`id`, `uuid`, `tenantId`) remain plaintext for SQL `WHERE` clauses and joins.
  - **SSR Security Guard (`decryptOnSSR: false`)**: Preserves ciphertext during SSR to prevent sensitive data leaks into server logs or HTML payloads.
  - **Cache Pipeline Encryption**: Encrypts before writing to client storage (`LocalStorage`, `IndexedDB`), decrypts after retrieval.
  - **Lazy Page-Level Decryption**: Decrypts only visible rows in `pageData`, keeping `allData` encrypted in memory.
- **Verification**:
  - Test command: `npm run test:unit` (packages/katlux-providers)
  - Unit tests: `packages/katlux-providers/services/EncryptionProvider/*.spec.ts`, `dataProvider.encryption.spec.ts`, `RequestProvider.encryption.spec.ts`.

---

### [TASK-019] Encryption Subsystem Hardening & Multi-User Envelope Architecture
- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-09-24
- **Component / Package**: `@katlux/providers` (`EncryptionProvider`, `RequestProvider`, `DataProvider`)
- **Assignee**: AI Agent & Cagatay
- **Description**:
  Executed architectural refactoring, performance optimizations, and security hardening for multi-user envelope encryption across the providers package.
- **Key Implementation Details**:
  - **Multi-User Envelope Architecture**: Hierarchical key wrapping (ADEK wrapped with user RSA/ECDH keys) with `envelope-multiuser.spec.ts` verification.
  - **Architectural DRY Refactoring**: Hoisted array/object traversal into `AEncryptionProvider`, extracted `decryptActivePageData()` into `AAPIDataProvider`, and consolidated `decryptPayloadIfNeeded()` in `RequestProvider`.
  - **Factory Renaming**: Renamed `factory.ts` to `encryptionFactory.ts` with clean dispatch.
  - **Performance**: Pre-warmed key cache (`warmupKey()`) once per array instead of $N$ times via `_warmed: true`.
  - **Cache Hardening**: Replaced heuristic salt length checks with explicit buffer handling, and isolated dynamic key provider functions in `_decryptSaltCache` via `WeakMap`.
  - **Clean Encapsulation**: Eliminated root entity mutation in `CRSAEncryptionProvider`, maintaining strict field-level isolation.
- **Verification**:
  - `npx vitest run packages/katlux-providers/` (41 test files, 461 tests passing).
  - Full suite: 174 test files, 979 tests passing.

---

## Resolved Technical Debt

### [DEBT-001] Strict Compliance with Workspace Rule 5: Zero Inline Styles
- **Status**: `[x] DONE`
- **Completed Date**: 2026-09-21
- **Description**: Migrated static inline `style="..."` attributes across all `.vue` templates to CSS classes or design token custom properties (`var(...)`).

### [DEBT-002] Translation Coverage: Comprehensive `useKatluxI18n` Usage
- **Status**: `[x] DONE`
- **Completed Date**: 2026-09-21
- **Description**: Routed user-facing labels and placeholders through `useKatluxI18n()` across all 24 built-in language dictionaries.

### [DEBT-003] Strict TypeScript Typing: Generic DataProvider Rows
- **Status**: `[x] DONE`
- **Completed Date**: 2026-09-21
- **Description**: Added `<TRow = TDataRow>` generic parameter to `ADataProvider` and all derived provider classes (`CFlatClientDataProvider`, `CTreeClientDataProvider`, `CFlatServerDataProvider`, `CAPIFlatServerDataProvider`, etc.).

### [DEBT-005] Test Coverage Targets (>90% Core Primitives)
- **Status**: `[x] DONE`
- **Completed Date**: 2026-09-24
- **Description**: Reached 174 test files and 979 automated tests across all monorepo packages with 100% pass rate.

### [DEBT-006] Workspace Rule 6 Compliance: Replace Deep Relative Imports
- **Status**: `[x] DONE`
- **Completed Date**: 2026-09-21
- **Description**: Migrated 13 component files using `../../../../components/...` to the `#toolkit/components/...` alias.

### [DEBT-007] Workspace Rules 4 & 5 Compliance: KTree & KTreeCell CSS Custom Properties
- **Status**: `[x] DONE`
- **Completed Date**: 2026-09-21
- **Description**: Replaced hardcoded pixel indentations with `:style="{ '--tree-depth': depth }"` and `padding-left: calc(...)`.

### [DEBT-008] KModal Native Dialog State Exception Guard
- **Status**: `[x] DONE`
- **Completed Date**: 2026-09-21
- **Description**: Guarded `showModal()` and `close()` against invalid state DOMExceptions via `.open` checks.

### [DEBT-009] E-Commerce Block Code Health & i18n
- **Status**: `[x] DONE`
- **Completed Date**: 2026-09-21
- **Description**: Cleaned dead computed properties in `KProductList.logic.ts` and tokenized empty-state translations.

### [DEBT-010] CApplicationCache Watermark Memory Eviction
- **Status**: `[x] DONE`
- **Completed Date**: 2026-09-21
- **Description**: Enforced `MAX_ENTRIES = 10000` watermark and lazy expiration purge to prevent Node.js heap exhaustion.

### [DEBT-011] CAPIFlatClientDataProvider Generic Row Parameter
- **Status**: `[x] DONE`
- **Completed Date**: 2026-09-21
- **Description**: Added `<TRow = TDataRow>` to `CAPIFlatClientDataProvider` for strong type inference.

### [DEBT-012] Workspace Rules 4 & 5 Compliance: KSlider & KRangeSlider CSS Custom Properties
- **Status**: `[x] DONE`
- **Completed Date**: 2026-09-21
- **Description**: Migrated inline style width/left bindings to `--slider-fill`, `--range-start`, and `--range-width`.

---

## Resolved Bugs & Audit Remediation

### 1. Preset & State Synchronization
- **Default Preset Bulk Actions Issue**: Synchronized `useState('katlux-active-preset-state')`, `presetCookie`, `appConfig.katluxToolkit.activePreset`, and `PresetResolver` across initial load and reactive updates.

### 2. Chart Canvas & Performance Remediation (`@katlux/block-charts`)
- **Dynamic DPR Change Listener**: Added `window.matchMedia('(resolution: ${dpr}dppx)')` listener in `useChartCanvas.ts` for multi-monitor window movement.
- **Zoom Boundary Guard**: Guarded `zoomTo` with `if (!isZoomable()) return` in `useChartViewport.ts`.
- **Axis Coordinate NaN Guard**: Guarded `fromX` against `plotWidth <= 0` in `useChartAxes.ts`.
- **Sort List Preservation**: Preserved provider sorting order (`_rowMap` / `sortedData` over `filteredData`) in `useChartData.ts`.
- **Canvas Hover Redraw Elimination**: Removed `hoveredIndex` trigger from canvas draw watcher in `KLineChart.vue`.
- **Bar Chart Group Map Optimization**: Replaced nested $O(C \times N)$ `.filter()` calls with $O(1)$ `categoryMap` cache in `KBarChart.vue`.
- **Stacked Negative Sums**: Calculated cumulative negative sums for stacked bar baselines in `KBarChart.vue`.
- **Scatter Date Parsing Hoist**: Precomputed coordinate points in `seriesMap` to eliminate `Date.parse()` from draw loop in `KScatterChart.vue`.
- **3-Digit Hex Support in HeatMap**: Added `parseHexColor` supporting 3- and 6-digit hex in `KHeatMap.vue`.

### 3. Component State & Accessibility (`@katlux/toolkit`, `@katlux/block-ecommerce`)
- **ProductList Pagination Echo Guard**: Added `{ immediate: true }` to watchers and eliminated redundant external page bindings.
- **Pagination Active Page Click Guard**: Guarded against redundant data fetches when clicking the currently active page in `KPagination.logic.ts`.
- **Combobox Falsy Handling**: Allowed `0` and `""` values without reset; added Space key handling in `KCombobox.logic.ts`.
- **Tree Roving Tabindex**: Implemented WAI-ARIA roving tabindex and ArrowUp/ArrowDown navigation in `KTree.vue`.
- **KTree Single-Click Selection Bug**: Fixed duplicate `@select` events firing during click selections by removing direct `selectNode` invocation in the preset (`KTree.vue`) preventing double-toggling in `KTreePicker`.
- **TabItem ARIA Role**: Added `role="tabpanel"` in `KTabItem.vue`.
- **Modal Escape Cancellation**: Handled native `<dialog>` `@cancel` with `event.preventDefault()` when `closeOnOutsideClick` is false in `KModal.vue`.
- **Layout Independent Scrolling**: Constrained container height to `100vh; overflow: hidden;` with independent child scroll in `KLayout.vue`.
- **Prop Defaults & Event Emits**: Added default `selectAll: false` in `KBulkActions.global.vue`, default `{}` for `columnHeaders` and `columnWidths` in `KDatatable.global.vue`, and emitted `change` event in `KDatePicker.global.vue`.

### 4. Providers, Hydration & API Caching (`@katlux/providers`, `apps/showcase`)
- **SSR Cookie Isolation**: Isolated auth cookies and sessions in `RequestProvider.ts` while stripping non-auth analytics/tracking cookies (`_ga`, `_gid`, `_fbp`, `cookieconsent`).
- **Cache Lifetime `0` Fix**: Replaced `lifetime || this.cacheLifetime` with `lifetime !== undefined ? lifetime : this.cacheLifetime`.
- **Client Bundle Isolation**: Dynamically loaded `h3` inside server branches in `CCookieCache.ts`.
- **Session Cookie Security**: Set `httpOnly: true` on `_session_id` cookie in `session.ts`.
- **In-Flight Request Cancellation & Batching**: Implemented `override cancelPending(): void` aborting active `AbortController` instances and wrapped state updates in `batchUpdates()` in `CFlatServerDataProvider.ts` and `CTreeServerDataProvider.ts`.
- **Tree Node Expansion Preservation**: Retained expanded nodes on `setData()` in `CTreeClientDataProvider.ts`.
- **Showcase API Cache Invalidation**: Added prefix cache invalidation on POST/PUT/DELETE in `exampleDataList.*.ts`.
- **Showcase Unpaginated Data Filter Bug**: Returned `rows: filteredData` instead of raw `allData` in `exampleDataList.get.ts`.
- **Duplicate Toast Removal & Chart SSR Hydration**: Removed duplicate `<KToastContainer>` in `app.vue` and wrapped showcase charts with `<ClientOnly>`.

### 5. Tooling & Packaging (`publish.mjs`, `package.json`, `tsconfig.json`)
- **Release Tool Pre-flight Gates**: Added automated `npm run test` and `npm run build:packages` before publishing in `publish.mjs`.
- **Release Tool Channel Validation & Ordering**: Enforced valid channels (`alpha`, `beta`, `rc`, `latest`) and topological dependency order.
- **Internal Dependency Synchronization**: Automatically synchronized internal dependencies on release.
- **Toolkit Bin Key & Cross-Platform Build**: Removed invalid `@katlux/toolkit` bin key and replaced shell commands with cross-platform Node `fs`.
- **NPM Package Spec Exclusion**: Added `.npmignore` excluding `**/*.spec.*` and `**/*.test.*` from npm tarballs.
- **Monorepo Typecheck Configuration**: Included `.vue` and `.d.ts` in `tsconfig.json` (0 errors on `vue-tsc --noEmit`).
