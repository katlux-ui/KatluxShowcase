# [DEBT-034] BDD Step Definitions Silent No-Op `When` Guards and Fallback `Then` Locators

- **Status**: `[x] CLOSED`
- **Priority**: `P2`
- **Package**: `tests/bdd`
- **Created**: `2026-11-08`

## 1. Summary & Context

Commit `557aa41` ("bdd test suite cosmetic assertions") replaced the generated `.KPanel, ..., body` locators in `tests/bdd/steps/components.steps.ts`, `providers.steps.ts`, and `theming.steps.ts`. However, inspecting the updated step definitions against Section C3 of the audit report shows that many steps still cannot fail when the underlying feature is broken:

1. **Silent conditional `if (await locator.isVisible().catch(() => false))` guards in `When` steps**:
   - Across [`tests/bdd/steps/components.steps.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/tests/bdd/steps/components.steps.ts#L251-L439) (e.g. `L253`, `L284`, `L317`, `L350`, `L358`, `L366`, `L398`, `L428`, `L436`, etc.) and [`tests/bdd/steps/theming.steps.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/tests/bdd/steps/theming.steps.ts#L190-L207) (`L192`, `L204`), `When` steps check `if (await btn.isVisible().catch(() => false)) { await btn.click() }`.
   - If the button or input selector does not match the DOM, `isVisible()` returns `false` and the `When` step silently succeeds without performing any interaction!
2. **`Then` steps that ignore expected parameters or fall back to generic page-wide tags (`html`, `input`, `pre`, `code`)**:
   - In [`tests/bdd/steps/theming.steps.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/tests/bdd/steps/theming.steps.ts#L185-L214), `Given('the showcase application is loaded with the default preset')` and `Then('CSS custom properties like {string} and {string} swap to their dark palette values')` use `page.locator('html[data-preset], body[data-preset], div[data-preset], html').first()` (where `html` always matches) and only assert `expect(prop1.length).toBeGreaterThan(0)` without reading `getComputedStyle(document.documentElement).getPropertyValue(prop1)`!
   - In [`tests/bdd/steps/components.steps.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/tests/bdd/steps/components.steps.ts#L329-L338) and [`L372-L381`](file:///home/cagatay/Desktop/projects/KatluxShowcase/tests/bdd/steps/components.steps.ts#L372-L381), `Then('the input displays the formatted date {string}', async ({ page }, arg: string)` and `Then('the input shows {string}', async ({ page }, arg: string)` ignore `arg` completely and only check `await expect(page.locator('... input').first()).toBeVisible()`.

## 2. Affected Files

- `tests/bdd/steps/components.steps.ts`
- `tests/bdd/steps/theming.steps.ts`
- `tests/bdd/steps/providers.steps.ts`

## 3. Acceptance Criteria

- [x] Remove silent `if (await locator.isVisible().catch(() => false))` guards from `When` steps in `tests/bdd/steps/*.steps.ts`; every `When` step must unconditionally locate and interact with its target control (failing the scenario if the control cannot be found).
- [x] Remove catch-all HTML tag fallbacks (`html`, `main`, `input`, `pre`, `code`) from `Then` locators in `components.steps.ts`, `theming.steps.ts`, and `providers.steps.ts`.
- [x] Ensure every parameterized `Then` step (such as formatted date/time input values and dark-mode CSS custom property swaps) asserts the actual DOM value or computed style against the step parameter (`arg` / `prop1` / `prop2`).

