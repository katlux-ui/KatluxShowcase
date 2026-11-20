# [DEBT-049] BDD Steps: Remaining Weak Then-Assertions (Visibility-Only, Unused Parameters, toBeAttached) After DEBT-020/034 Restoration

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `tests/bdd` (`tests/bdd/steps/*.steps.ts`)
- **Type**: `Refactor`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Updated**: 2026-11-20
- **Closed At**: 2026-11-20T16:13:24.563Z

---

## 1. Objective

Re-evaluation of audit finding "Last commit weakened browser tests instead of fixing them". The core regression is fixed at HEAD: `Run Automated BDD Feature Tests` is back in `.github/workflows/ci.yml`, no `isVisible().catch(() => false)` guards or `// Pass cleanly` bodies remain in the step files read, the closing assertions (tab content hidden, dropdown/context-menu closed, alert dismissed) are strict again, and DEBT-020/DEBT-034 are correctly closed.

However, the step suite still contains assertions that cannot fail for the behaviour they name (found while re-reading `components.steps.ts`, `components.layout-and-selection.steps.ts`, `components.data-and-tree.steps.ts`, `theming.steps.ts`):
- `Then('the rows are sorted alphabetically by name')` only asserts the first cell is visible (no ordering check).
- `Then('the datatable updates to show only rows matching {string}')` checks only the first row.
- `Then('if singleExpand is true, section {int} collapses automatically')` only asserts `toBeAttached` (always true).
- `Then('child items are spaced evenly with a 1.5rem margin or gap')`, `Then('responsive grid columns wrap smoothly into stacked rows')`, and `When('a KGrid container is rendered with direction/gap/justify')` ignore their parameters and only check visibility.
- `Then('the filtered count badge updates accordingly')`, `Then('the time header scale adjusts to weekly intervals')`, `Then('all icons inherit the current text color...')` assert visibility only.
- `Then('the virtual viewport smoothly slides...')` / `Then('tasks are rendered as horizontal bars...')` are visibility-only.

There is also no automated guard that prevents the original regression from recurring (e.g. a lint/audit check failing CI on `isVisible().catch`, `, body` selectors, or empty/comment-only `Then` bodies).

---

## 2. Scope & Requirements

- Strengthen each listed step to assert the behaviour in its text (sorted order of the first N cell values, every visible row matches the filter, computed gap/direction/justify, accordion collapsed state via `aria-expanded`, icon `color`/`font-size` inheritance, ruler interval labels), consuming all declared parameters.
- Where a stronger assertion fails because of real component behaviour, file a dedicated BUG task instead of weakening the step (per DEBT-020 policy).
- Add a lightweight audit script (e.g. extend `scripts/ai-bdd.mjs` or a new `scripts/audit-bdd-steps.mjs`) that fails on: `isVisible().catch`, `, body` fallback selectors, comment-only step bodies, steps that declare parameters but never use them in an assertion; run it in CI before `npm run test:bdd`.
- Run `npm run ai:test:bdd` (with port 3000 free) and `npm run ai:check`.

---

## 3. Acceptance Criteria

- [x] Every step listed in the problem statement asserts the behaviour it names and uses all its parameters.
- [x] Newly exposed component defects (if any) are logged as separate BUG tasks, not masked.
- [x] A BDD step audit runs in CI and fails on guard patterns, `body` fallbacks, comment-only bodies and unused parameters.
- [x] `npm run test:bdd` passes in CI with the strengthened steps.
