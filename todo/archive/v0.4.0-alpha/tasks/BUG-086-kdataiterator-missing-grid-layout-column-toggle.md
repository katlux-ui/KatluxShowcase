# BUG-086: `KDataIterator` Showcase Missing Grid View / 3-Column Layout Toggle on `/components/dataIterator`

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P2` (Component / Showcase Parity Defect) |
| **Package** | `@katlux/toolkit`, `@katlux/preset-modern`, `apps/showcase` |
| **Subsystem** | `KDataIterator` / `/components/dataIterator` |
| **Affected Files** | `packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue`<br>`apps/showcase/pages/components/dataIterator.vue`<br>`docs/features/components/data-display.feature`<br>`tests/bdd/steps/components.steps.ts` |
| **Target Milestone** | `v0.4.0-alpha` |

---

## 1. Problem Statement & BDD Verification Context

During `[DEBT-020]` hardening of `tests/bdd/steps/components.steps.ts`, the previous step definition for `"the user selects grid view with 3 columns"` matched generic `button:has-text("3")`, which clicked pagination page `3` rather than an actual Grid layout toggle:

- Strictly scoping to `.k-data-iterator button[aria-label*="grid" i], .k-data-iterator button:has-text("Grid")` exposed that neither `KDataIterator.vue` nor `apps/showcase/pages/components/dataIterator.vue` implements a Grid / List view switcher or 3-column grid toggle.

---

## 2. Acceptance Criteria

- [x] Implement Grid / List layout toggle controls (`columns="3"` / grid view) in `KDataIterator` and/or `/components/dataIterator` (or align the BDD feature specification with the intended showcase scope after Feature Freeze).
- [x] Verify `docs/features/components/data-display.feature` passes 100% under strict `components.steps.ts` assertions.

