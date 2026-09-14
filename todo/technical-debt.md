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
- **Current State**: 137 test files, 549 tests passing (100% pass rate).
- **Goal**: Achieve >90% code coverage across all core primitives in `@katlux/toolkit`.
- **Tasks**:
  - [x] KCombobox: Full unit test coverage for virtual scrolling, search, multi-select, keyboard navigation, and dataProvider integration (`KCombobox.logic.spec.ts`).
  - [x] KTreeView: Unit tests for node toggle, selection, cascade, and descendant collapsing (`tests/toolkit/KTreeView.unit.test.ts`).
  - [x] KDatatable: Unit tests for server-side sorting, pagination sync, and filter dispatch (`tests/toolkit/KDatatable.server.test.ts`).
  - [x] KDatePicker: Edge-case tests for leap years, month transitions, and multiple date formats (`tests/toolkit/KDatePicker.edge.test.ts`).

---

### [DEBT-006] Workspace Rule 6 Compliance: Replace Deep Relative Imports
- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Area**: `@katlux/toolkit` default preset components
- **Description**:
  Migrate 13 component files in `packages/katlux-toolkit/src/runtime/presets/default/components/` that use `../../../../components/...` to the configured workspace module alias `#toolkit/components/...`.

---

### [DEBT-007] Workspace Rule 4 & 5 Compliance: KTree & KTreeCell CSS Custom Properties
- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Area**: `KTree.vue` and `KTreeCell.vue`
- **Description**:
  Replace hardcoded inline pixel indentations (`:style="{ paddingLeft: depth * 24 + 'px' }"`) with CSS custom properties (`:style="{ '--tree-depth': depth }"` and `padding-left: calc(var(--tree-depth, 0) * var(--tree-indent, 20px))`).

---

### [DEBT-008] KModal Native Dialog State Exception Guard
- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Area**: `KModal.vue`
- **Description**:
  Guard calls to `dialogRef.value.showModal()` and `dialogRef.value.close()` with `!dialogRef.value.open` and `dialogRef.value.open` checks to prevent uncaught browser `DOMException: InvalidStateError`.

---

### [DEBT-009] E-Commerce Block Code Health & i18n
- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Area**: `@katlux/block-ecommerce` (`KProductList.logic.ts`, `KProductList.vue`)
- **Description**:
  Remove unused computed `gridStyles` and `listStyles` in `KProductList.logic.ts` (dead code), update `emptyText` to use `t('No products found')`, and add missing attributes/slots to showcase documentation.

---

### [DEBT-010] CApplicationCache Watermark Memory Eviction
- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-beta`
- **Area**: `@katlux/providers` (`CApplicationCache.ts`)
- **Description**:
  Bound static server storage with `MAX_ENTRIES = 10000` and automatic `purgeExpiredEntries()` during `set()` to prevent unbounded Node.js heap accumulation across long-running server processes.

---

### [DEBT-011] CAPIFlatClientDataProvider Generic Row Parameter
- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Area**: `@katlux/providers` (`CAPIFlatClientDataProvider.ts`)
- **Description**:
  Add `<TRow = TDataRow>` generic parameter to `CAPIFlatClientDataProvider` for consistency with all other providers, allowing consumers to strongly type flat client API datasets.

---

### [DEBT-012] Workspace Rules 4 & 5 Compliance: KSlider & KRangeSlider CSS Custom Properties
- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-beta`
- **Area**: `@katlux/toolkit` and `@katlux/preset-modern` (`KSlider.vue`, `KRangeSlider.vue`)
- **Description**:
  Migrate inline style width and left bindings to CSS custom properties (`--slider-fill`, `--range-start`, `--range-width`) with scoped SCSS `var(...)` bindings.
