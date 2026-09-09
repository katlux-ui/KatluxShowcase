# Katlux Technical Debt & Code Health Tracker

This document tracks architectural technical debt, code health targets, performance optimizations, and compliance with project engineering guidelines.

---

## 1. High Priority Code Health Targets

### [DEBT-001] Strict Compliance with Workspace Rule 5: Zero Inline Styles
- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-beta`
- **Area**: All component templates across `@katlux/toolkit` and showcase pages
- **Description**:
  Per Katlux Workspace Rule 5, using `style="..."` inline in component templates is strictly forbidden (except dynamic CSS Custom Property bindings such as `:style="{ '--custom-var': value }"`).
- **Tasks**:
  - [ ] Run AST grep/regex search for static `style="..."` attributes in `.vue` files.
  - [ ] Migrate any hardcoded pixel margins/paddings to CSS classes or design token variables.
  - [ ] Add an ESLint rule / linter check in CI to prevent regression.

---

### [DEBT-002] Translation Coverage: Comprehensive `useKatluxI18n` Usage
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Area**: User-facing labels, aria labels, and placeholder strings
- **Description**:
  Ensure all hardcoded strings (e.g. "Select an item", "Search...", "Next", "Previous", "No results found") in `@katlux/toolkit` components route through `useKatluxI18n()` with English and Turkish fallback catalogs.
- **Tasks**:
  - [ ] Audit `KCombobox`, `KDatatable`, `KDatePicker`, `KModal`, and `KAlert`.
  - [ ] Add missing keys to the default locale dictionaries.
  - [ ] Add unit tests verifying language switching.

---

### [DEBT-003] Strict TypeScript Typing: Eliminate `any` Casts
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Area**: `@katlux/providers` & `@katlux/toolkit`
- **Description**:
  Replace remaining `any` type assertions with generic types (e.g. `TDataRow`, `TEntity`, `Record<string, unknown>`).
- **Tasks**:
  - [ ] Enable `noImplicitAny: true` in `tsconfig.json`.
  - [ ] Refactor `ADataProvider` methods to strictly type data row entities and filters.

---

### [DEBT-004] Bundle Size Optimization & Tree-Shaking Validation
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v1.0.0-GA`
- **Area**: `@katlux/toolkit` build output
- **Description**:
  Verify that consuming applications importing only a single component (e.g. `import { KButton } from '@katlux/toolkit'`) do not bundle the entire component library.
- **Tasks**:
  - [ ] Run `rollup-plugin-visualizer` / `vite-bundle-visualizer` on showcase and package builds.
  - [ ] Confirm sideEffects field in `package.json` correctly isolates component styles.
  - [ ] Ensure icons and chart modules are tree-shaken when unused.

---

### [DEBT-005] Test Coverage Targets
- **Status**: `[~] IN PROGRESS`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-beta`
- **Current State**: 119 test files, 411 tests passing.
- **Goal**: Achieve >90% code coverage across all core primitives in `@katlux/toolkit`.
- **Tasks**:
  - [x] KCombobox: Full unit test coverage for virtual scrolling, search, multi-select, and dataProvider integration (18 tests passing).
  - [ ] KTreeView: Unit tests for node toggle, selection, and cascade.
  - [ ] KDatatable: Unit tests for server-side sorting and filter dispatch.
  - [ ] KDatePicker: Edge-case tests for leap years and timezones.
