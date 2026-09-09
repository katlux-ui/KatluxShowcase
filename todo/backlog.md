# Katlux Engineering Backlog

This backlog contains prioritized, actionable development tasks. Tasks are categorized by functional domain and tagged with priority (`P0` to `P3`) and target milestones.

---

## Quick Navigation
- [Component Enhancements (@katlux/toolkit)](#1-component-enhancements-katluxtoolkit)
- [Providers & Caching (@katlux/providers)](#2-providers--caching-katluxproviders)
- [Theming & Presets (@katlux/presets)](#3-theming--presets-katluxpresets)
- [Developer Experience & Showcase (@katlux/showcase)](#4-developer-experience--showcase)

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

### [TASK-002] KDatatable Sticky Headers & Virtual Row Scrolling
- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: `@katlux/toolkit` / `KDatatable`
- **Assignee**: Unassigned
- **Description**:
  Support continuous virtual scrolling in `KDatatable` as an alternative to traditional paginated navigation. When virtual scrolling is enabled, table headers should stick to the top of the scrollable container, and rows should be virtualized dynamically.
- **Acceptance Criteria**:
  - [ ] Add optional `virtualScroll: boolean` prop to `KDatatable`.
  - [ ] Keep `<thead>` sticky during scroll via CSS `position: sticky`.
  - [ ] Seamlessly integrate with `dataProvider.fetchPage()` when scroll nears bottom threshold.
  - [ ] Support custom row height calculations.
- **Verification**:
  - Showcase page: `/components/datatable`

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
