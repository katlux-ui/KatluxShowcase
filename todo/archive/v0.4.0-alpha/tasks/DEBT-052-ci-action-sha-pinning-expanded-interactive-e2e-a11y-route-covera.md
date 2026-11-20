# [DEBT-052] CI Action SHA Pinning, Expanded Interactive E2E & A11y Route Coverage, and Workflow/BDD Doctor Cleanup

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `.github/workflows/ci.yml`, `tests/e2e/**`, `tests/bdd/steps/**`, `todo/tasks/**`
- **Type**: `Testing / CI`
- **Assignee**: Unassigned

---

## 1. Objective

Re-evaluation of m2, m4, m6, and m9 (`.github/workflows/ci.yml`, `tests/e2e/**`, `todo/tasks/**`) after `DEBT-040` identified several remaining minor CI, E2E/A11y, and workflow hygiene gaps:

1. **GitHub Actions Still Pinned by Mutable Tag & Commented-Out Deploy Block in `ci.yml` (`.github/workflows/ci.yml:22,25,57-78`)**:
   - `actions/checkout@v4` and `actions/setup-node@v4` are still pinned to mutable major version tags rather than immutable commit SHAs.
   - Lines 57–78 of `.github/workflows/ci.yml` still retain commented-out manual Vercel deployment steps while actual deployment remains uncoupled from CI.
2. **E2E Suite Limited to 7 Basic Checks & A11y Audit Limited to 7 Routes (`tests/e2e/showcase_ui.spec.ts`, `tests/e2e/accessibility.spec.ts`)**:
   - While `tests/e2e/accessibility.spec.ts` was updated to fail on both `'critical'` and `'serious'` axe-core violations, it still only scans 7 pages (`/`, `button`, `tabs`, `combobox`, `modal`, `contextmenu`, `layout`), omitting complex data/chart/ecommerce components (`datatable`, `tree`, `gantt`, `datepicker`, `encryption`, `blocks/charts`, `blocks/ecommerce`).
   - `tests/e2e/showcase_ui.spec.ts` still contains only 7 tests (4 of which only check `expect(heading).toBeVisible()`).
3. **Workflow Doctor Collisions, Stale Refs & Unmatched BDD Steps (`katlux_workflow_inspect({ action: "doctor" })`)**:
   - Active task IDs `TASK-009` and `TASK-010` collide with archived `v0.2.0-alpha` tasks `TASK-009` and `TASK-010`.
   - `TASK-013` references `.agents/skills/katlux-providers/caching-tiers.md` instead of `.agents/skills/katlux-providers/providers/caching-tiers.md`.
   - 4 BDD feature steps in `docs/features/blocks/charts.feature`, `docs/features/providers/cache-providers.feature`, and `docs/features/providers/request-providers.feature` have no matching step definitions in `tests/bdd/steps/`.

---

## 2. Scope & Requirements

- 1. Pin `actions/checkout` and `actions/setup-node` to full commit SHAs in `.github/workflows/ci.yml` and remove commented-out Vercel CLI steps.
- 2. Add interactive Playwright E2E tests in `tests/e2e/showcase_ui.spec.ts` and expand axe-core WCAG 2.1 AA audits in `tests/e2e/accessibility.spec.ts` across data, date, encryption, chart, and ecommerce pages.
- 3. Fix duplicate active task IDs (`TASK-009`, `TASK-010`), update stale file references in `TASK-013`, and implement step definitions for the 4 unmatched BDD steps.

---

## 3. Acceptance Criteria

- [ ] Pin all GitHub Actions in `.github/workflows/ci.yml` (`actions/checkout`, `actions/setup-node`) to immutable full 40-character commit SHAs with trailing version comments, and remove the dead commented-out Vercel deployment steps from `ci.yml`.
- [ ] Expand `tests/e2e/showcase_ui.spec.ts` beyond the 7 basic page/heading checks to verify real interactive flows on complex showcase pages (`datatable` sorting/filtering/pagination, `combobox` selection/search, `modal` open/close, `tree` expand/select, `datepicker` selection, `encryption` interactive encrypt/decrypt, and `blocks/charts` & `blocks/ecommerce`).
- [ ] Expand `tests/e2e/accessibility.spec.ts` (`critical` and `serious` axe-core WCAG 2.1 AA violation checks) beyond the initial 7 routes to include `/components/datatable`, `/components/tree`, `/components/gantt`, `/components/datepicker`, `/providers/request/encryption`, `/blocks/charts`, and `/blocks/ecommerce`.
- [ ] Resolve the workflow and BDD hygiene issues surfaced by `katlux_workflow_inspect({ action: "doctor" })`: re-key active `TASK-009` (`KDrawer`) and `TASK-010` (`KColorPicker`) so they do not collide with archived `v0.2.0-alpha` task IDs, fix the stale `.agents/skills/katlux-providers/providers/caching-tiers.md` path in `TASK-013`, and implement or align the 4 unmatched BDD steps in `docs/features/blocks/charts.feature`, `docs/features/providers/cache-providers.feature`, and `docs/features/providers/request-providers.feature`.
