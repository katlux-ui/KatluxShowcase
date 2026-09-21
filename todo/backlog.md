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

## 3. Presets & Styling (`@katlux/presets`, `@katlux/toolkit`)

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

*(All currently scheduled tasks completed. See `todo/completed/milestone-v0.2.0-alpha.md`)*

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
