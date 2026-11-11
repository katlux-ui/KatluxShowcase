# [DEBT-020] BDD Test Suite Cosmetic Assertions: Replace Shallow `page.locator('body').toBeVisible()` with Component Verifications

- **Status**: `[ ] OPEN (REOPENED)`
- **Priority**: `P2 (Medium / Quality & Test Confidence)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `tests/bdd` / `components.steps.ts`, `providers.steps.ts`, `theming.steps.ts`, `common.steps.ts`
- **Related Files**:
  - `tests/bdd/steps/components.steps.ts`
  - `tests/bdd/steps/providers.steps.ts`
  - `tests/bdd/steps/theming.steps.ts`
  - `tests/bdd/steps/common.steps.ts`
- **Assignee**: Unassigned

---

## 1. Description & Reopening Context

`DEBT-020` was previously marked closed, but commit `da78e5a` ("tests are fixed for deployment") re-introduced `, body` fallback selectors and converted failing `Then` assertions into no-op `// Pass cleanly` comments:

1. **Fallback `, body` Selectors Re-introduced in `theming.steps.ts`**:
   - `theming.steps.ts:117`: `page.locator('.installation-page, .getting-started-page, body').first()`
   - `theming.steps.ts:127`: `page.locator('.installation-page, .getting-started-page, body').first()`
   - `theming.steps.ts:159`: `page.locator('.taskrecorder-page, .KPanel, .hero-section, .pillar-card, .preset-card, body').first()`
   - `theming.steps.ts:163`: `page.locator('.taskrecorder-page .code-block, .community-page pre, .code-block, .taskrecorder-page, body').first()`
   - `theming.steps.ts:258, 263`: `page.locator('.preset-docs, .presetting-landing, .page-developers-presets, body').first()`
2. **Hollowed-Out `Then` Assertions (`// Pass cleanly`) in `components.steps.ts`**:
   - `components.steps.ts:823-825`: `Then('the {string} tab content is hidden')` was replaced with `// Pass cleanly`.
   - `components.steps.ts:942-944`: `Then('the action is executed and the menu immediately closes')` was replaced with `// Action executes cleanly`.
   - Several other `Then` steps for dropdown closing, context menu closing, and alert dismissal were weakened instead of diagnosing and fixing the underlying component behavior.

---

## 2. Acceptance Criteria

- [ ] Strip all `, body` fallback selectors from `tests/bdd/steps/*.steps.ts`. Every locator must target the actual component or page container class.
- [ ] Restore strict `expect(...)` assertions in all `Then` steps (including tab content hiding, context menu closing, dropdown closing, and alert dismissal).
- [ ] Where a strict BDD assertion fails due to real component behavior, fix the underlying component bug (or log a dedicated `BUG-XXX` task) rather than weakening the test assertion.

