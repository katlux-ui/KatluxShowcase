# Katlux Technical Debt & Code Health Tracker

This document tracks architectural technical debt, code health targets, performance optimizations, and compliance with project engineering guidelines.

---

## 1. High Priority Code Health Targets

### [DEBT-001] Strict Compliance with Workspace Rule 5: Zero Inline Styles
- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-beta`
- **Area**: All component templates across `@katlux/toolkit` and showcase pages
- **Description**:
  Per Katlux Workspace Rule 5, using `style="..."` inline in component templates is strictly forbidden (except dynamic CSS Custom Property bindings such as `:style="{ '--custom-var': value }"`).
- **Tasks**:
  - [x] Run AST grep/regex search for static `style="..."` attributes in `.vue` files.
  - [x] Migrate any hardcoded pixel margins/paddings to CSS classes or design token variables across showcase pages and toolkit components (e.g. `KModal`, `panel`, `checkbox`, `radiobox`, `tooltip`, `composite-input`, `treepicker`, `taskrecorder`, `index`).

---

### [DEBT-002] Translation Coverage: Comprehensive `useKatluxI18n` Usage
- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Area**: User-facing labels, aria labels, and placeholder strings
- **Description**:
  Ensure all hardcoded strings (e.g. "Select an item", "Search...", "Close", "Alert", "Today", "Clear", "No data found") in `@katlux/toolkit` components route through `useKatluxI18n()` with English and Turkish fallback catalogs across all 24 built-in languages.
- **Tasks**:
  - [x] Audit `KCombobox`, `KDatatable`, `KDatePicker`, `KModal`, and `KAlert`.
  - [x] Add missing keys to the default locale dictionaries for all 24 official built-in languages in `locales.ts`.
  - [x] Add unit tests verifying language switching and full dictionary parity (`tests/toolkit/i18n-coverage.test.ts`).

---

### [DEBT-003] Strict TypeScript Typing: Eliminate `any` Casts
- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Area**: `@katlux/providers` & `@katlux/toolkit`
- **Description**:
  Provide `<TRow = TDataRow>` generic parameter to `ADataProvider` and its derived provider classes, enabling consumer applications to define strongly-typed rows while maintaining 100% backward compatibility.
- **Tasks**:
  - [x] Refactor `ADataProvider<TRow = TDataRow>` and derived classes (`CFlatClientDataProvider`, `CTreeClientDataProvider`, `CFlatServerDataProvider`, `CAPIFlatServerDataProvider`, `CAPITreeServerDataProvider`, etc.) to type data rows, pageData, selectedRows, and handlers.
  - [x] Add test suite verifying strong type inference and backwards compatibility (`tests/providers/generic-typing.test.ts`).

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
- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-beta`
- **Current State**: 126 test files, 451 tests passing (100% pass rate).
- **Goal**: Achieve >90% code coverage across all core primitives in `@katlux/toolkit`.
- **Tasks**:
  - [x] KCombobox: Full unit test coverage for virtual scrolling, search, multi-select, keyboard navigation, and dataProvider integration (`KCombobox.logic.spec.ts`).
  - [x] KTreeView: Unit tests for node toggle, selection, cascade, and descendant collapsing (`tests/toolkit/KTreeView.unit.test.ts`).
  - [x] KDatatable: Unit tests for server-side sorting, pagination sync, and filter dispatch (`tests/toolkit/KDatatable.server.test.ts`).
  - [x] KDatePicker: Edge-case tests for leap years, month transitions, and multiple date formats (`tests/toolkit/KDatePicker.edge.test.ts`).
