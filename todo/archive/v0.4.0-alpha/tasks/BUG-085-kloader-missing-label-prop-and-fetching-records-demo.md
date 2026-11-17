# BUG-085: `KLoader` Missing Status Label Support & `"Fetching records..."` Demo on `/components/loader`

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P2` (Component / Showcase Parity Defect) |
| **Package** | `@katlux/toolkit`, `@katlux/preset-modern`, `apps/showcase` |
| **Subsystem** | `KLoader` / `/components/loader` |
| **Affected Files** | `packages/katlux-toolkit/src/runtime/presets/default/components/KLoader/KLoader.vue`<br>`apps/showcase/pages/components/loader.vue`<br>`docs/features/components/feedback-status.feature`<br>`tests/bdd/steps/components.steps.ts` |
| **Target Milestone** | `v0.4.0-alpha` |

---

## 1. Problem Statement & BDD Verification Context

During `[DEBT-020]` hardening of `tests/bdd/steps/components.steps.ts`, removing shallow `if (await ...isVisible())` / container fallbacks exposed a real gap between `docs/features/components/feedback-status.feature` and the implemented component/showcase:

- Scenario `Displaying animated loading indicators (/components/loader)` navigates to `/components/loader`, toggles loading (`Toggle Loading`), and asserts:
  - `.KLoader.is-loading .KLoader__spinner` is visible (passes).
  - Status text `"Fetching records..."` is visible (`fails`).
- Neither `KLoader.vue` nor `apps/showcase/pages/components/loader.vue` currently accepts or renders a `"Fetching records..."` loading label.

---

## 2. Acceptance Criteria

- [x] Decide whether `KLoader` supports a `label` / default status text slot or `/components/loader` renders a loading label alongside the overlay spinner.
- [x] Verify `docs/features/components/feedback-status.feature` passes 100% under strict `components.steps.ts` assertions without weakening the test.

