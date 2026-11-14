# BUG-087: `/home/getting-started` Missing Interactive Sample Textbox & Reset Playground Demo

| Metadata | Details |
| :--- | :--- |
| **Status** | `[ ] OPEN` |
| **Priority** | `P2` (Showcase / Feature Spec Gap) |
| **Package** | `apps/showcase` |
| **Subsystem** | Home / Getting Started (`/home/getting-started`) |
| **Affected Files** | `apps/showcase/pages/home/getting-started.vue`<br>`docs/features/home/getting-started.feature`<br>`tests/bdd/steps/common.steps.ts` |
| **Target Milestone** | `v0.4.0-alpha` |

---

## 1. Problem Statement & BDD Verification Context

During `[DEBT-020]` hardening of `tests/bdd/steps/common.steps.ts`, removing the `if (await ...isVisible())` skip guards on `Testing interactive playground components` exposed that `apps/showcase/pages/home/getting-started.vue` contains only static documentation and `CodeBlock` snippets:

- Scenario `User interacts with the live interactive demo on the getting started page` navigates to `/home/getting-started`, attempts to type `"Admin User"` into `.getting-started-page .KTextbox input:visible`, and asserts interactive feedback / `"Reset"`.
- No `.KTextbox` or interactive playground form exists on `/home/getting-started`.

---

## 2. Acceptance Criteria

- [ ] Add an interactive `KTextbox` + `"Reset"` playground example on `apps/showcase/pages/home/getting-started.vue` (or remove/relocate that scenario from `docs/features/home/getting-started.feature` once Feature Freeze ends).
- [ ] Verify `docs/features/home/getting-started.feature` passes 100% under strict `common.steps.ts` assertions.

