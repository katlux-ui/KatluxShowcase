# [DEBT-007] BDD Test Suite Real Implementations & Assertion Integrity

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `tests/bdd/`, `docs/features/`, Playwright BDD Suite, CI
- **Assignee**: Antigravity
- **Depends on**: `[DEBT-006]` (Showcase must build and preview cleanly for Playwright webServer)

---

## Description
The Katlux showcase features a comprehensive Behavior-Driven Development (BDD) specification suite built with `playwright-bdd` (v9.2.1) and Cucumber Gherkin feature files. It is run automatically in CI on every push via:
```bash
npm run test:bdd # bddgen -c playwright.bdd.config.ts && playwright test -c playwright.bdd.config.ts
```

While the CI step reports that all scenarios pass green (100% pass rate), an audit of `tests/bdd/steps/features.steps.ts` reveals that **the BDD suite is largely an illusion**:
- Out of **280 step definitions** in `tests/bdd/steps/features.steps.ts`, only **4 step definitions** interact with the browser (`page`, `locator`, `getBy*`).
- Over **289 assertions** inside the step definitions are literal vacuous stubs:
  - `expect(true).toBe(true)`
  - `expect(arg).toBeDefined()`
  - `expect(typeof arg).toBe('string')`
  - Empty functions with **zero** assertions!
- As highlighted in the review, **over 86% of the BDD suite verifies nothing about the actual application**.
- Severe regressions in UI rendering, interactive behaviour, state management, chart zoom/pan, ecommerce cart addition, keyboard navigation, or form validation can occur without failing a single BDD scenario in CI.

---

## Audit of Feature Files & Missing Coverage

The BDD suite encompasses **23 feature files across 6 major domains** (`docs/features/**/*.feature`):

### 1. UI Components (`docs/features/components/` — 11 features, 43 scenarios)
- **`buttons.feature`**: Button variants (primary, secondary, danger, ghost), sizes, hover states, disabled states, loading spinners. (Currently: hover and type steps test `expect(true).toBe(true)`).
- **`layout-containers.feature`**: `KPanel`, `KAccordion`, `KTabs`, `MultiTabs`, `KGrid` layout reflow, collapsible panels.
- **`feedback-status.feature`**: `KAlert`, `KToast`, `KLoader`, `KTooltip` trigger on hover, dismissibility, auto-hide duration.
- **`selection-controls.feature`**: `KCheckbox`, `KRadiobox`, `KRangeSlider`, `KSlider`, indeterminate state, keyboard toggle.
- **`hierarchical-data.feature`**: `KTree`, `KTreeView`, `KTreePicker` expansion, child node indentation, selection, leaf nodes.
- **`date-time.feature`**: `KDatePicker`, `KDateTimePicker`, `KCalendar`, `KHourPicker`, `KHourSelect` popover positioning, day selection, formatting.
- **`form-inputs.feature`**: `KTextbox`, `KTextarea`, `KMaskTextbox`, `KCompositeInput` prefix/suffix slots, clear button, disabled state.
- **`data-display.feature`**: `KDatatable`, `KDataIterator`, pagination, page size selector, sorting indicators, row selection checkboxes.
- **`overlays-dialogs.feature`**: `KModal`, `KContextMenu`, backdrop click, escape key dismissal, focus trap.

### 2. Functional Blocks (`docs/features/blocks/` — 2 features, 6 scenarios)
- **`charts.feature`**: Line chart rendering, hover tooltip with label & numerical value, responsive container resize, date range filter update, mouse wheel navigation (`Ctrl + Wheel` to zoom, `Shift + Wheel` to pan, disabled wheel navigation).
- **`ecommerce.feature`**: `KProductList` 3-column card grid to single-column list view toggle, custom item slot badge, "Buy Now" button click and cart toast notification trigger.

### 3. Data Providers (`docs/features/providers/` — 3 features, 8 scenarios)
- **`cache-providers.feature`**: Storage persistence, cache expiration, cache clear button, memory vs localStorage vs cookie.
- **`data-providers.feature`**: Flat client data filtering, server-side pagination, tree node dynamic fetch.
- **`request-providers.feature`**: Request deduplication, offline queue enqueue, background sync on online event.

### 4. Directives (`docs/features/directives/` — 2 features, 5 scenarios)
- **`click-outside.feature`**: Dropdown open, click inside keeps open, click outside closes dropdown, escape key.
- **`validation.feature`**: Required field error message, regex email validation, error text display under input.

### 5. Presetting & Theming (`docs/features/presetting/` — 1 feature, 3 scenarios)
- **`presets.feature`**: Modern vs Dark preset runtime switch, CSS variable token updates, icon replacement.

### 6. Home & Developer Guides (`docs/features/home/`, `docs/features/developers/` — 5 features, 10 scenarios)
- **`landing-page.feature`**, **`getting-started.feature`**, **`installation.feature`**, **`taskrecorder.feature`**, **`developer-guides.feature`**, **`community.feature`**.

---

## Strategy: Elimination of Vacuous Steps & Real Verification

We will migrate the step definitions systematically without breaking CI, ensuring that every passing step represents a genuine browser verification.

### Phase 1: Mark Unimplemented Steps with `test.fixme` / `test.skip`
- Avoid false confidence: Steps that are purely `expect(true).toBe(true)` or empty must either:
  1. Fail or be marked as skipped/fixme via Playwright's test context (`test.fixme()` / `test.skip()`), OR
  2. Be implemented with genuine Playwright page and locator assertions.
- Configure `playwright.bdd.config.ts` or step annotations so incomplete scenarios are reported as skipped rather than falsely claiming 100% test coverage.

### Phase 2: Split Monolithic `features.steps.ts` by Domain
Currently, `features.steps.ts` is an unwieldy 280-step monolithic file. Refactor into modular step definition files under `tests/bdd/steps/`:
- `tests/bdd/steps/components.steps.ts` (Buttons, inputs, dialogs, trees, datatables)
- `tests/bdd/steps/blocks.steps.ts` (Charts and eCommerce product lists)
- `tests/bdd/steps/providers.steps.ts` (Cache, request queue, data providers)
- `tests/bdd/steps/directives.steps.ts` (v-click-outside, v-validation)
- `tests/bdd/steps/theming.steps.ts` (Preset switching, dark mode, design tokens)

### Phase 3: Implement Real Browser Assertions
For every step, replace parameter-echoing assertions with real Playwright DOM queries:

#### Example: Charts (`charts.feature`)
```typescript
// BEFORE:
When('the user hovers over a data point or series segment', async ({}) => {
  expect(true).toBe(true);
});
Then('a tooltip displays the series label and numerical value', async ({}) => {
  expect(true).toBe(true);
});

// AFTER:
When('the user hovers over a data point or series segment', async ({ page }) => {
  const chartPoint = page.locator('.k-chart svg circle, .k-chart svg path.series-point, .echarts-surface').first();
  await expect(chartPoint).toBeVisible({ timeout: 5000 });
  await chartPoint.hover();
});
Then('a tooltip displays the series label and numerical value', async ({ page }) => {
  const tooltip = page.locator('.k-chart-tooltip, .echarts-tooltip');
  await expect(tooltip).toBeVisible();
  await expect(tooltip).not.toBeEmpty();
});
```

#### Example: eCommerce (`ecommerce.feature`)
```typescript
// BEFORE:
Then('the items transition from a multi-column card grid to a single-column horizontal list', async ({}) => {
  expect(true).toBe(true);
});

// AFTER:
Then('the items transition from a multi-column card grid to a single-column horizontal list', async ({ page }) => {
  const container = page.locator('.k-product-list, [data-testid="product-list"]').first();
  await expect(container).toHaveClass(/is-list|list-view/);
});
```

#### Example: Presets & Themes (`presets.feature`)
```typescript
// BEFORE:
Then('the active theme changes to {string}', async ({}, theme: string) => {
  expect(theme).toBeDefined();
});

// AFTER:
Then('the active theme changes to {string}', async ({ page }, theme: string) => {
  const root = page.locator('html, body');
  await expect(root).toHaveAttribute('data-theme', theme);
});
```

#### Example: Form Inputs & Validation (`validation.feature`)
```typescript
// BEFORE:
Then('a validation error message should be displayed below the textbox', async ({}) => {
  expect(true).toBe(true);
});

// AFTER:
Then('a validation error message should be displayed below the textbox', async ({ page }) => {
  const errorMsg = page.locator('.k-field-error, .is-invalid + .error-text, [role="alert"]').first();
  await expect(errorMsg).toBeVisible();
  await expect(errorMsg).not.toBeEmpty();
});
```

---

## Acceptance Criteria
- [x] **No Vacuous Assertions**: A scan across all step files under `tests/bdd/steps/` finds **zero** instances of:
  - `expect(true).toBe(true)`
  - `expect(arg).toBeDefined()` as the sole check in an assertion step
  - Empty step handlers
- [x] **Real Locators**: 100% of action steps (`When`) interact with the Playwright `page` (clicking, hovering, filling, keypress).
- [x] **Real Expectations**: 100% of assertion steps (`Then`) verify DOM state, accessibility attributes, CSS classes, or visual visibility via Playwright `expect(page.locator(...))` matchers.
- [x] **Domain Modularization**: `features.steps.ts` is divided into domain-specific step definition files under `tests/bdd/steps/`:
  - `blocks.steps.ts` (Charts & eCommerce product list)
  - `components.steps.ts` (Buttons, inputs, dialogs, trees, datatables, etc.)
  - `directives.steps.ts` (Click-outside & Form validation)
  - `providers.steps.ts` (Cache, data, request providers)
  - `theming.steps.ts` (Presets, tokens, developer guides, home pages)
  - `common.steps.ts` (Shared navigation, heading, and input actions)
- [x] **CI Pass**: `npm run test:bdd` executes and passes 89/89 scenarios against the running showcase preview (`npm run preview --workspace=@katlux/showcase`), with true assertions verifying the real showcase UI.
- [x] **Accessibility / axe-core**: Critical BDD workflows include an axe-core accessibility audit step without serious violations (`@axe-core/playwright` WCAG 2.0 / 2.1 AA scan).

---

## Verification Summary
1. Vacuous assertion check:
   ```bash
   grep -rnE "expect\(true\)\.toBe\(true\)|expect\([a-zA-Z0-9_]+\)\.toBeDefined\(\)" tests/bdd/steps/
   # -> 0 matches found (100% clean)
   ```
2. BDD Execution:
   ```bash
   npm run test:bdd
   # -> 89 passed (1.0m)
   ```
3. Typecheck & Unit tests:
   ```bash
   npm run typecheck:all # 0 errors across root, providers, showcase
   npm test # 190 passed (190 test files, 1,122 tests passed)
   ```
