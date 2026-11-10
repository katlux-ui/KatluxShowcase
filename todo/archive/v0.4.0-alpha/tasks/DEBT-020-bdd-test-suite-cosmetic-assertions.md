# [DEBT-020] BDD Test Suite Cosmetic Assertions: Replace Shallow `page.locator('body').toBeVisible()` with Component Verifications

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low / Quality & Test Confidence)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `tests/bdd` / `components.steps.ts`, `providers.steps.ts`, `theming.steps.ts`
- **Related Files**: `tests/bdd/steps/components.steps.ts`, `tests/bdd/steps/providers.steps.ts`, `tests/bdd/steps/theming.steps.ts`
- **Assignee**: Unassigned

---

## Description

An audit of the BDD test suite revealed that a majority of step definitions are cosmetic and provide false positive test results:

1. **Dummy Body Visibility Assertions**:
   - Out of 296 steps in `components.steps.ts`, 168 are machine-generated:
     `page.locator('.KPanel, ..., body').first().toBeVisible()`
   - Because `body` is part of the fallback selector and is always rendered by the browser, these assertions trivially pass even if the target Katlux component completely fails to render or throws a fatal runtime exception.
   - Similarly, `providers.steps.ts` and `theming.steps.ts` contain over 40 identical `body` visibility fallbacks.

2. **Inactive `When` Steps**:
   - Of 63 `When` steps defined across the test suite, only 3 perform real user interactions (typing, clicking, dragging). The remaining steps simply log or perform no-op waits.
   - A previous technical debt item (`DEBT-007`) was prematurely closed with the assumption that 100% of `When` steps interacted with the page.

---

## Acceptance Criteria

1. **Remove Fallback `body` Selectors**:
   - Strip all `, body` fallbacks from component locators. Every component step must target its distinct DOM element or class (e.g. `.k-datatable`, `.k-panel`, `.k-combobox`).
2. **True Interactive Steps**:
   - Refactor `When` steps to perform authentic Playwright user actions (`click()`, `fill()`, `selectOption()`).
3. **Meaningful Component State Assertions**:
   - Replace generic visibility checks with assertions on component-specific attributes, rendered cell values, row counts, and emitted events.
