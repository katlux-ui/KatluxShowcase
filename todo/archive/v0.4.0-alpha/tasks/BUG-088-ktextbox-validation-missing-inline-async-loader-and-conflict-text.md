# BUG-088: Validation Showcase Async Username Demo Missing Inline Input Loader & Expected Conflict Message

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P2` (Component / Showcase Parity Defect) |
| **Package** | `@katlux/toolkit`, `@katlux/preset-modern`, `apps/showcase` |
| **Subsystem** | `KTextbox` / `/directives/validation` |
| **Affected Files** | `packages/katlux-toolkit/src/runtime/components/KTextbox/KTextbox.logic.ts`<br>`packages/katlux-toolkit/src/runtime/components/KTextbox/KTextbox.global.vue`<br>`packages/katlux-toolkit/src/runtime/presets/default/components/KTextbox/KTextbox.vue`<br>`packages/katlux-preset-modern/src/runtime/components/KTextbox/KTextbox.vue`<br>`apps/showcase/pages/directives/validation/index.vue`<br>`apps/showcase/pages/components/textbox.vue`<br>`docs/features/directives/validation.feature`<br>`tests/bdd/steps/directives.steps.ts` |
| **Target Milestone** | `v0.4.0-alpha` |

---

## 1. Problem Statement & BDD Verification Context

During `[DEBT-020]` hardening of `tests/bdd/steps/directives.steps.ts`, removing the hidden `/directives/validation -> /components/textbox` redirect exposed a genuine disparity in the `"Debounced asynchronous username uniqueness check"` scenario on `/directives/validation`:

- `docs/features/directives/validation.feature` expects:
  1. `Then a debounced loader icon appears inside the input` (checking `.KTextbox .KLoader.is-loading` or `.KTextbox .loading`), whereas `KTextbox.vue` has no loading/spinner prop or inline loader element and `validation/index.vue` only renders `.async-indicator .async-dot.checking` outside the input.
  2. `And the validationText shows "Username is already taken"`, whereas `validation/index.vue:993` renders `'Username "${clean}" is already registered by another account'` (`Template` `#code` at line 489 shows `` `Username "${newVal}" is already taken` ``).

---

## 2. Acceptance Criteria

- [x] Align `KTextbox` loading state indicator support (or async demo/spec) and unify the conflict `validationText` message across `apps/showcase/pages/directives/validation/index.vue` and `docs/features/directives/validation.feature`.
- [x] Verify all scenarios in `docs/features/directives/validation.feature` pass under strict `directives.steps.ts` assertions.

