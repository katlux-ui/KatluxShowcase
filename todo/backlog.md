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
- [Developer Experience & AI Tooling](#4-developer-experience--ai-tooling)
- [Architecture & Framework Independence](#5-architecture--framework-independence)

---

## 1. Component Enhancements (`@katlux/toolkit`)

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

### [TASK-020] KDatatable Built-in Interactive Column Sorting UI (`allowSortButtons`)
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: `@katlux/toolkit`, `@katlux/presets`, `@katlux/preset-modern` / `KDatatable`
- **Assignee**: Unassigned
- **Description**:
  Provide an opt-in, clean in-header sorting UI across all presets featuring a `KDatatable` implementation (currently `@katlux/toolkit` default preset and `@katlux/preset-modern`). When enabled via `allowSortButtons`, headers render dedicated ascending and descending icon buttons (using existing `chevron` or `arrow` SVGs). The dual-icon design clearly signals sortability at a glance: in neutral state, both icons appear in a subtle muted color; clicking Asc activates ascending and highlights the Asc button; clicking Desc activates descending and highlights the Desc button; clicking an already active button deactivates it back to neutral (`sortList = []`). The active sort directly mutates `dataProvider.sortList` and previous sort state is forgotten.
- **Acceptance Criteria**:
  - [ ] Implement across all presets containing `KDatatable`:
    - Default preset in `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue`).
    - Modern preset in `@katlux/preset-modern` (`packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue`).
  - [ ] Add `allowSortButtons?: boolean | string[]` prop to `KDatatable`:
    - `true`: enable sort buttons on all visible columns.
    - `string[]`: enable sort buttons only on specified column field names.
    - `false` (default): disabled for backwards compatibility (headers remain static text).
  - [ ] Header Sort UI & Button Interaction:
    - Each sortable header displays a compact dual-button group (Asc and Desc icons using `chevron` or `arrow-up`/`arrow-down`).
    - **Neutral State**: Both icons shown in muted color (`--table-sort-icon-muted`, e.g. 35% opacity), providing clear visual affordance that the column is sortable.
    - **Asc Active**: Asc icon button highlighted with primary theme color (`--color-primary`); Desc icon remains muted.
    - **Desc Active**: Desc icon button highlighted with primary theme color (`--color-primary`); Asc icon remains muted.
    - **Deactivation to Neutral**: Clicking the currently active button switches the state back to neutral (`sortList = []`).
    - Clicking the opposite button switches directly to that direction.
  - [ ] Directly mutates/updates `dataProvider.sortList`:
    - Activating a column sets `sortList = [{ field, direction }]`.
    - Toggling an active button off sets `sortList = []` (relying on raw order, previous state is forgotten).
    - Activating a different column immediately replaces active sort.
  - [ ] Custom `headerSlots` retain precedence if provided by developers.
  - [ ] Accessibility (WCAG 2.1 AA):
    - Set `aria-sort="ascending" | "descending" | "none"` on sortable `<th>` elements.
    - Asc/Desc buttons have unique `aria-label` (e.g. `Sort {field} ascending`, `Remove sort for {field}`).
    - Full keyboard navigation support (`Tab`, `Enter`, `Space`).
  - [ ] Documentation Updates:
    - Update `/components/datatable` in showcase explaining `allowSortButtons` and the direct-state replacement behavior.
    - Update `.agents/skills/katlux-components/SKILL.md` with `allowSortButtons` prop and usage pattern.
  - [ ] Comprehensive unit tests verifying prop toggling, button activation, neutral reset, provider sync, and keyboard triggers in all presets.
- **Technical Notes**:
  - Zero shadow state in `KDatatable`: `dataProvider.sortList` remains the single source of truth.
  - Use scoped SCSS and CSS custom properties (`--table-sort-icon-muted`, `--table-sort-icon-active`).
- **Verification**:
  - Command: `npx vitest run packages/katlux-toolkit/src/runtime/components/KDatatable/ packages/katlux-preset-modern/`
  - Showcase page: `/components/datatable`

---

### [TASK-021] KDatatable Mobile Responsive Card / Stacked Layout Mode
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: `@katlux/toolkit`, `@katlux/preset-modern` / `KDatatable`
- **Assignee**: Unassigned
- **Description**:
  Provide an opt-in or breakpoint-driven mobile card layout mode for `KDatatable` across all presets. On narrow mobile viewports (`<= 640px` or `<= 768px`), dense multi-column tabular grids can be difficult to read when requiring extensive horizontal scrolling. Card mode transforms each row into an independent, elevated vertical card with key-value pairs for visible fields, clear row selection affordances, and a dedicated action button bar at the bottom.
- **Acceptance Criteria**:
  - [ ] Implement across all presets featuring `KDatatable` (`@katlux/toolkit` default preset and `@katlux/preset-modern`).
  - [ ] Add `mobileLayout?: 'scroll' | 'card' | 'auto'` prop to `KDatatable` (default: `'scroll'` for backwards compatibility):
    - `'scroll'`: Preserves standard horizontal table scrolling with responsive container and stacked footer.
    - `'card'`: Always renders rows as individual stacked cards.
    - `'auto'`: Automatically switches to card layout on viewports below `--breakpoint-md` (768px) or customizable `cardBreakpoint`.
  - [ ] Card Layout Structure & Semantics:
    - Retains accessible table roles (`role="table"`, `role="row"`, `role="cell"`) or provides appropriate accessible list markup with `aria-label`.
    - Card Header: Displays primary identifier / title column and row selection checkbox (when `bulkActions` are enabled).
    - Card Body: Formats each column as a clean label-value pair (`<dt>` / `<dd>` or CSS grid key-value display) utilizing `columnHeaders` for labels.
    - Card Footer: Renders `rowActions` aligned neatly across the bottom of the card with touch-friendly tap targets (`min-height: 36px`).
  - [ ] Full slot compatibility: Named cell slots (`#cell-[fieldName]`) render transparently inside card value regions.
  - [ ] State synchronization: Full bi-directional binding with `dataProvider`, pagination, selection (`selectedRows`, `selectAll`), and sorting.
  - [ ] Showcase documentation: Add interactive mobile layout toggle in `/components/datatable` with live viewport simulation.
  - [ ] Comprehensive unit tests verifying prop switching, slot rendering, and selection inside card mode.
- **Technical Notes**:
  - Maintain zero layout shift during pagination transitions.
  - Rely on CSS custom properties for styling: `--table-card-bg`, `--table-card-border`, `--table-card-radius`, `--table-card-shadow`.
- **Verification**:
  - Command: `npx vitest run tests/pages/components/datatable.test.ts`
  - Showcase page: `/components/datatable`

---

### [TASK-022] KDatatable Mobile Master-Detail & Expandable Row Details Mode
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: `@katlux/toolkit`, `@katlux/preset-modern` / `KDatatable`
- **Assignee**: Unassigned
- **Description**:
  Implement master-detail and expandable row capabilities for `KDatatable`. On space-constrained screens or mobile viewports, displaying every column simultaneously creates information overload. Master-Detail mode allows displaying only primary columns (e.g. ID, Title, Status) in the compact master row, while non-primary or secondary fields collapse into an expandable accordion panel beneath each row, or open into a slide-over / bottom sheet upon tapping a row.
- **Acceptance Criteria**:
  - [ ] Add `expandable?: boolean` and `mobileDetailMode?: 'accordion' | 'sheet' | 'none'` props to `KDatatable`.
  - [ ] Add `#row-details="{ row, index, close }"` template slot for custom rich detail views (e.g. embedded sub-tables, detailed metadata forms, activity histories).
  - [ ] Automatic fallback accordion: If `#row-details` is not provided, automatically renders non-primary columns (or fields flagged as secondary via `secondaryFields?: string[]`) inside an animated expansion drawer.
  - [ ] Interactive expand/collapse controls:
    - Accessible chevron toggle button on each row with `aria-expanded="true|false"` and `aria-controls`.
    - Opt-in `expandOnRowClick?: boolean` enabling entire row clicks to toggle expansion.
  - [ ] Smooth expand/collapse transition animations adhering to `--transition-normal`.
  - [ ] Keyboard accessibility: `Enter` / `Space` on row or toggle button toggles expansion; `Escape` collapses expanded row.
  - [ ] Works across both default preset and `preset-modern`.
  - [ ] Documentation and interactive showcase example in `/components/datatable`.
  - [ ] Unit tests for expansion state tracking, slot binding, keyboard triggers, and event emissions (`@row-expand`, `@row-collapse`).
- **Technical Notes**:
  - Maintain independent expansion state (`expandedRowIds: Set<any>`) or single-expansion accordion mode (`accordionSingle?: boolean`).
  - Seamless integration with virtual scrolling (`itemHeight` recalculation or fixed expansion heights).
- **Verification**:
  - Command: `npx vitest run tests/pages/components/datatable.test.ts`
  - Showcase page: `/components/datatable`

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

*(Completed tasks [TASK-018] and [TASK-019] archived to `todo/completed/milestone-v0.2.0-alpha.md`)*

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

## 4. Developer Experience & AI Tooling

### [TASK-023] Katlux MCP Server for AI-Assisted Development
- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-10-01
- **Target Milestone**: `v0.3.0`
- **Component / Package**: `@katlux/mcp` / `@katlux/toolkit`
- **Assignee**: Antigravity Agent
- **Description**:
  Build an MCP (Model Context Protocol) server that gives AI coding assistants surgical, on-demand access to Katlux APIs — replacing bulk skill file loading with targeted tool calls. Instead of an agent loading a 42KB component reference to find one prop table, it calls `get_component_api("KDatatable")` and gets ~800 tokens of exactly what it needs.

  This is the highest-leverage AI optimization available after the skill file split, and the foundation for a future Katlux-trained model (the tool outputs become training data).

  **Implementation Plan**: Detailed architecture and phased rollout available in [Implementation Plan](file:///home/cagatay/.gemini/antigravity-ide/brain/e61b3298-04e6-4de6-9956-ebdb187e08a8/mcp_server_implementation_plan.md).

- **Acceptance Criteria**:
  - [x] Implement MCP server as `@katlux/mcp` (standalone package, zero Nuxt dependency).
  - [x] **`katlux_get_component(name)`**: Returns props, slots, events, and a usage example for a single component. Sourced from the structured component manifest.
  - [x] **`katlux_get_provider(name)`**: Returns targeted usage examples for a specific `ADataProvider` subclass (e.g. `CAPIFlatServerDataProvider`, `CFlatClientDataProvider`).
  - [x] **`katlux_list_icons(query?)`**: Returns the full list of available `KIcon` icon names (48 SVG icons) with fuzzy search. Eliminates AI guessing icon names.
  - [x] **`katlux_get_tokens(category?)`**: Returns CSS custom properties for a given token category (color, spacing, buttons, inputs, etc.) or all tokens if no category given.
  - [x] **`katlux_scaffold(template, options)`**: Generates a boilerplate Nuxt page with the correct Katlux structure for common patterns (`datatable-page`, `form-with-validation`, `chart-dashboard`, `tree-explorer`).
  - [x] **`katlux_validate_code(code)`**: Validates a Pug/Vue snippet against known Katlux component APIs — catches wrong prop names, missing required props, hardcoded values that should be CSS vars. Returns structured errors with fix suggestions.
  - [x] Expose the MCP server via `npx @katlux/mcp` and `npx @katlux/toolkit mcp` CLI commands, with zero-config IDE auto-configuration for Cursor, Antigravity, and VS Code in `katlux-add-ref`.
  - [x] Full unit test suite in `packages/katlux-mcp/tests/` (21/21 passing tests).
- **Notes**:
  - The existing skill files (`.agents/skills/katlux-*/SKILL.md`) serve as the data source for tools like `get_component_api`. The MCP server is the runtime layer on top of them.
  - Expected token reduction per task: ~85–95% vs. skill file loading; ~60–80% vs. NuxtUI/PrimeVue alternatives that rely on training data alone.
  - The `validate_katlux_code` tool closes the debug loop — agents self-correct before hitting the filesystem, eliminating a full write→error→fix round trip.
  - Tool outputs from `scaffold_page` and `get_component_api` form a natural Q→A training corpus for a future Katlux fine-tuned model.
- **Verification**:
  - MCP server connects successfully in Cursor, Claude Desktop, and Antigravity IDE.
  - Agent can build a full datatable + server-side provider page using only MCP tool calls, without loading any skill files.
  - `validate_katlux_code` catches at least: wrong prop names, missing `dataProvider`, hardcoded hex colors.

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
