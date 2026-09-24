# Katlux Technical Debt & Code Health Tracker

This document tracks architectural technical debt, code health targets, performance optimizations, and compliance with project engineering guidelines.

---

## 1. Active Technical Debt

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

## 2. Archived & Resolved Technical Debt

All technical debts resolved during Milestone `v0.2.0-alpha` have been migrated to the milestone archive:
👉 **[`todo/completed/milestone-v0.2.0-alpha.md`](milestone-v0.2.0-alpha.md#resolved-technical-debt)**

Summary of resolved debt items:
- **`[DEBT-001]`** Strict Compliance with Workspace Rule 5: Zero Inline Styles
- **`[DEBT-002]`** Translation Coverage: Comprehensive `useKatluxI18n` Usage
- **`[DEBT-003]`** Strict TypeScript Typing: Eliminate `any` Casts (`ADataProvider<TRow>`)
- **`[DEBT-005]`** Test Coverage Targets (>90% across core primitives, 174 test files / 979 tests)
- **`[DEBT-006]`** Workspace Rule 6 Compliance: Replace Deep Relative Imports (`#toolkit/...`)
- **`[DEBT-007]`** Workspace Rule 4 & 5 Compliance: KTree & KTreeCell CSS Custom Properties
- **`[DEBT-008]`** KModal Native Dialog State Exception Guard
- **`[DEBT-009]`** E-Commerce Block Code Health & i18n
- **`[DEBT-010]`** CApplicationCache Watermark Memory Eviction (`MAX_ENTRIES = 10000`)
- **`[DEBT-011]`** CAPIFlatClientDataProvider Generic Row Parameter (`<TRow = TDataRow>`)
- **`[DEBT-012]`** Workspace Rules 4 & 5 Compliance: KSlider & KRangeSlider CSS Custom Properties

