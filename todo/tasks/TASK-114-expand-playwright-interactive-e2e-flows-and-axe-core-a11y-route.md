# [TASK-114] Expand Playwright interactive E2E flows and axe-core A11y route coverage

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: tests/e2e/**
- **Type**: `Testing`
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T18:34:47.594Z
- **Updated**: 2026-11-20
- **Closed At**: 2026-11-20T19:07:04.439Z

---

## 1. Objective

Split from DEBT-052: `tests/e2e/showcase_ui.spec.ts` contains only 7 basic tests (4 of which only check `expect(heading).toBeVisible()`), and `tests/e2e/accessibility.spec.ts` only scans 7 routes, omitting complex data/chart/ecommerce/encryption components.

---

## 2. Scope & Requirements

- Add interactive Playwright E2E tests in `tests/e2e/showcase_ui.spec.ts` across data, date, encryption, chart, and ecommerce pages.
- Expand axe-core WCAG 2.1 AA audits in `tests/e2e/accessibility.spec.ts` across the 7 additional routes.

---

## 3. Acceptance Criteria

- [x] Expand `tests/e2e/showcase_ui.spec.ts` beyond the 7 basic page/heading checks to verify real interactive flows on complex showcase pages (`datatable` sorting/filtering/pagination, `combobox` selection/search, `modal` open/close, `tree` expand/select, `datepicker` selection, `encryption` interactive encrypt/decrypt, and `blocks/charts` & `blocks/ecommerce`).
- [x] Expand `tests/e2e/accessibility.spec.ts` (`critical` and `serious` axe-core WCAG 2.1 AA violation checks) beyond the initial 7 routes to include `/components/datatable`, `/components/tree`, `/components/gantt`, `/components/datepicker`, `/providers/request/encryption`, `/blocks/charts`, and `/blocks/ecommerce`.
