# Katlux Engineering Backlog

This backlog contains prioritized, actionable development tasks. Tasks are categorized by functional domain and tagged with priority (`P0` to `P3`) and target milestones.

---

## Monorepo Versioning & Umbrella Milestone Model
- **Umbrella Platform Milestones (`vX.Y.Z-alpha / beta / latest`)**: Milestones in this directory (e.g. `v0.2.0-alpha`, `v0.3.0-alpha`, `v1.0.0`) represent coordinated platform release waves and development sprints. Backlog tasks tag the platform milestone regardless of which package they touch.
- **Independent Package Lifecycles**: Packages in `packages/*` maintain independent semantic versions and release stages (`alpha`, `beta`, `rc`, `latest`). Adding a new preset or retiring an old block does not force version bumps across unrelated packages.
- **Publishing & Releases**: Releases are executed selectively using `npm run release` (`publish.mjs`) or `npm run release:dry` for dry-run simulation, which allows picking specific packages, choosing release channels, and auto-calculating or overriding next versions.
- **Milestone Completion Archive**: When closing a milestone into `todo/completed/milestone-<version>.md`, a **Shipment Manifest** documents the exact package versions released during that wave.

---

## Quick Navigation
- [Component Enhancements (@katlux/toolkit)](#1-component-enhancements-katluxtoolkit)
- [Providers & Caching (@katlux/providers)](#2-providers--caching-katluxproviders)
- [Presets & Styling (@katlux/presets, @katlux/toolkit)](#3-presets--styling-katluxpresets-katluxtoolkit)
- [Developer Experience & Showcase (@katlux/showcase)](#4-developer-experience--showcase)
- [Architecture & Framework Independence](#5-architecture--framework-independence)

---

## 1. Component Enhancements (`@katlux/toolkit`)

### [TASK-001] KTreeView Virtualization for Massive Hierarchies
- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-alpha`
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
- **Target Milestone**: `v0.2.0-alpha`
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
- **Status**: `[ ] IN PROGRESS`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-alpha`
- **Component / Package**: `@katlux/toolkit` / Navigation & Overlays (`KCombobox`, `KModal`, `KTabs`, `KContextMenu`)
- **Assignee**: Antigravity Agent
- **Description**:
  Ensure full WCAG 2.1 AA keyboard accessibility across interactive components. Users should be able to navigate lists, tabs, menus, and overlays using keyboard only with proper WAI-ARIA roles.
- **Acceptance Criteria**:
  - [x] `KCombobox`: `ArrowDown` / `ArrowUp` cyclic navigation; `Home` / `End` bounds; `Enter` selection; `Escape` closing; `aria-activedescendant` synced with item IDs.
  - [x] `KModal`: Native HTML5 `<dialog>` top-layer focus trapping; `Escape` dismissal; `role="dialog"`, `aria-modal="true"`.
  - [ ] `KTabs`: WAI-ARIA tablist roving navigation: `ArrowRight` / `ArrowLeft` cyclically shifts and activates active tab; `Home` / `End` activates first / last tab; active tab button receives DOM focus and scrolls into view.
  - [ ] `KContextMenu`: `role="menu"`, `aria-orientation="vertical"`; auto-focuses first item on open; `ArrowDown` / `ArrowUp` focus roving; `Home` / `End`; `Escape` dismissal.
  - [ ] Automated A11y Suite: `@axe-core/playwright` E2E audit testing showcase views with zero serious/critical WCAG 2.1 AA violations.
- **Verification**:
  - Manual keyboard testing & automated axe-core accessibility tests (`npx playwright test tests/e2e/accessibility.spec.ts`).

---

### [TASK-004] KDatePicker Range Selection Mode
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-alpha`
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
- **Target Milestone**: `v0.2.0-alpha`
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
  - [x] Update presetting guide and `KATLUX_AI_REFERENCE.md` with API, code examples, dynamic slots, subcomponent switching, and slot unmounting/state explanation.
  - [x] Unit tests in `tests/toolkit/KLayout.unit.test.ts` and `tests/pages/components/layout.test.ts`.
- **Verification**:
  - Test command: `npm run test` (143/143 test files passed, 589/589 tests)
  - Page tests: `npm run test:pages` (40/40 test files passed, 51/51 tests)
  - Typecheck: `npm run typecheck` (0 errors)
  - Showcase page: `/components/layout`

---

### [TASK-016] Schema-Based Form Validation Composable (`useKatluxForm`) with Zod & Standard Schema Support
- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-alpha`
- **Component / Package**: `@katlux/toolkit` / Form Validation
- **Assignee**: Unassigned
- **Description**:
  While Katlux inputs natively support clean, preset-styled validation via `:validation="state"` (e.g. `'error'`, `'warning'`, `'success'`) and `:validationText="msg"`, enterprise forms in large-scale applications are dominated by schema libraries. Manually tracking field dirtiness, validation states, and error message strings across dozens of inputs creates massive boilerplate.

  Provide a dedicated helper composable, `useKatluxForm()`, that integrates schema validation libraries (such as Zod, Valibot, or Standard Schema compliant validators) and automatically binds validation states, reactive values, and event listeners to Katlux form components (`KTextbox`, `KTextarea`, `KCombobox`, `KCheckbox`, `KRadiobox`, `KDatePicker`, etc.).

  - **Automatic Prop Binding**: Helper method (e.g. `register('fieldName')`) returning a binding contract `{ modelValue, 'onUpdate:modelValue', validation, validationText, onBlur }` that cleanly spreads onto or binds to any Katlux input.
  - **Schema Interoperability**: Support Zod and Standard Schema (`@standard-schema/spec`) specs to ensure compatibility across Zod, Valibot, ArkType, and Yup without lock-in.
  - **Granular Trigger Strategy**: Support `'onBlur'`, `'onChange'`, and `'onSubmit'` validation modes so developers can configure when error highlights appear.
  - **Form State Management**: Exposes `values`, `errors`, `isValid`, `isSubmitting`, `isDirty`, `touched`, `reset()`, and `handleSubmit(onValid, onInvalid)`.
- **Acceptance Criteria**:
  - [ ] Implement `useKatluxForm<TSchema>` composable in `@katlux/toolkit` with full TypeScript inference derived from the schema type.
  - [ ] Implement input registration helper (`register(fieldName)`) returning pre-bound `modelValue`, `validation`, and `validationText`.
  - [ ] Map schema validation issues (path, message) directly into Katlux visual validation props (`validation="error"`, `validationText="message"`).
  - [ ] Support nested field paths using dot notation (e.g. `register('billing.address.zipCode')`).
  - [ ] Implement `handleSubmit(onValid, onInvalid)` lifecycle handling asynchronous submission, pending state, and automatic focusing of the first invalid field.
  - [ ] Provide lightweight peer/adapter integration for Zod / Standard Schema with zero forced heavy dependencies.
  - [ ] Comprehensive unit tests verifying validation trigger timing, error clearing on edit, and form reset.
  - [ ] Add showcase documentation and enterprise form recipe with live interactive example.
- **Verification**:
  - Test command: `npm run test:unit`
  - Unit test: `packages/katlux-toolkit/src/runtime/composables/useKatluxForm.spec.ts`
  - Showcase recipe page: `/components/form` or `/components/textbox`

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
- **Target Milestone**: `v0.2.0-alpha`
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

---

## 3. Presets & Styling (`@katlux/presets`, `@katlux/toolkit`)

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
  - Documentation updated: `apps/showcase/pages/presetting/starting/creating.vue`, `apps/showcase/pages/developers/presets.vue`, and `.agents/skills/KATLUX_AI_REFERENCE.md`.
  - Feature spec renamed and updated: `docs/features/presetting/presets.feature`.

---

### [TASK-008] Preset Visual Playground & Live Token Export
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-alpha`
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
- **Target Milestone**: `v0.2.0-alpha`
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
- **Target Milestone**: `v0.2.0-alpha`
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

  #### Pillar 3: Framework Independence (Standalone Vue 3 Support)
  - **Abstract Nuxt Dependencies (`#app`)**:
    Replace direct imports of `useAppConfig()` and `useState()` with an internal `useKatluxContext()` that falls back to Vue's native `provide()` / `inject()`.
  - **Link Resolver**:
    Replace `<NuxtLink>` in default components with a dynamic resolver:
    ```vue
    <component :is="resolveLinkComponent()" :to="href">
    ```
    This allows Katlux to render `NuxtLink` in Nuxt, `RouterLink` in Vue Router SPAs, or standard `<a>` tags in standalone contexts.
  - **Dual Entry Packaging**:
    Export `@katlux/toolkit` as both a Nuxt module (`@katlux/toolkit/nuxt`) and a pure Vue 3 plugin (`@katlux/toolkit/vue` via `app.use(createKatlux())`).
- **Acceptance Criteria**:
  - [ ] Audit all Nuxt-specific dependencies in `@katlux/toolkit`: `#app` imports (`useNuxtApp`, `useAppConfig`, `useRuntimeConfig`), template/preset resolvers, and auto-imported composables.
  - [ ] Implement `useKatluxContext()` abstraction falling back to native Vue `provide()` / `inject()`.
  - [ ] Implement dynamic link component resolver (`resolveLinkComponent()`) supporting `NuxtLink`, `RouterLink`, and native `<a>`.
  - [ ] Prototype dual-entry packaging exporting both Nuxt module (`@katlux/toolkit/nuxt`) and pure Vue plugin (`@katlux/toolkit/vue` via `createKatlux()`).
  - [ ] Evaluate template compilation: investigate compatibility of Pug templates in standard Vite + `@vitejs/plugin-vue` pipelines.
  - [ ] Document technical strategy and necessary refactorings in a comprehensive RFC.
- **Verification**:
  - Feasibility RFC document in `docs/` and minimal Vite + Vue 3 test fixture.
