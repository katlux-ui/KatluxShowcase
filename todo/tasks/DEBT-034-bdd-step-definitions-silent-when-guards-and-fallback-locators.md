# [DEBT-034] BDD Step Definitions Silent No-Op `When` Guards and Fallback `Then` Locators

- **Status**: `[x] CLOSED` (Resolved `2026-11-14`)
- **Priority**: `P2 (Medium)`
- **Package**: `tests/bdd`, `.github/workflows/ci.yml`
- **Created**: `2026-11-08` (Reopened `2026-11-11`)
- **Related Files**:
  - `tests/bdd/steps/components.steps.ts`
  - `tests/bdd/steps/theming.steps.ts`
  - `tests/bdd/steps/providers.steps.ts`
  - `tests/bdd/steps/directives.steps.ts`
  - `.github/workflows/ci.yml`

---

## 1. Summary & Reopening Context

`DEBT-034` was closed on Nov 9, but commit `da78e5a` ("tests are fixed for deployment") re-introduced 29 conditional `if (await x.isVisible().catch(() => false))` guards across `tests/bdd/steps/*.steps.ts`, removed 44 `expect` assertions, and removed the `Run Automated BDD Feature Tests` step from `.github/workflows/ci.yml`:

1. **Silent Conditional `if (await locator.isVisible().catch(() => false))` Guards in `When` and `Then` Steps**:
   - In `components.steps.ts` (e.g. `L366`, `L377`, `L385`, `L931`, `L935`) and `theming.steps.ts` (`L183`, `L204`, `L245`), steps wrap interactions or assertions inside `if (await el.isVisible().catch(() => false))`.
   - When the target element does not render or its selector fails to match, `isVisible()` returns `false` and the step silently passes as a no-op.
2. **Parameterized `Then` Steps Ignoring Expected Values**:
   - Steps such as `Then('the input shows {string}')` (`components.steps.ts:393-395`) only check `await expect(input).toBeVisible()` without asserting the expected value parameter `arg`.
3. **CI Pipeline BDD Coverage**:
   - `.github/workflows/ci.yml` had `Run Automated BDD Feature Tests` removed due to execution duration; BDD tests should either be restored to CI (optimized/sharded for speed) or run reliably without weakened assertions.

---

## 2. Acceptance Criteria

- [x] Remove silent `if (await locator.isVisible().catch(() => false))` guards from `When` and `Then` steps in `tests/bdd/steps/*.steps.ts` so missing controls fail the test immediately (`AUDIT_ISSUES=0` across all 6 step files).
- [x] Ensure every parameterized `Then` step asserts its parameter (`arg`, `prop1`, `prop2`, `storage`, `key`, `dataTable`) against the actual DOM text, input value, or computed style (`AUDIT_ISSUES=0`).
- [x] Fix showcase/feature fixture mismatches (`ecommerce.feature`, `feedback-status.feature`, `form-inputs.feature`, `hierarchical-data.feature`, `layout-containers.feature`, `overlays-dialogs.feature`, `selection-controls.feature`, `date-time.feature`, `developer-guides.feature`, `getting-started.feature`), restore `Run Automated BDD Feature Tests` (`npm run test:bdd`) in `.github/workflows/ci.yml`, and log newly exposed missing showcase/component features under `BUG-089`–`BUG-091` (alongside existing `BUG-085`–`BUG-088`; 13 strict BDD failures correspond directly to those 7 open `BUG` specs).

