# [TASK-193] Address minor evaluation issues (Umbrella Tracker)

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Related Tasks**: TASK-193-01, TASK-193-02, TASK-193-03, TASK-193-04, TASK-193-05, TASK-193-06
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:58:06.715Z
- **Updated**: 2026-12-11
- **Closed At**: 2026-12-11T01:01:55.560Z

---

## 1. Objective

Umbrella tracker split into single-concern tasks per the One Task = One Concern policy:

| Sub-Task | Status | Scope | Focus |
| :--- | :--- | :--- | :--- |
| `[TASK-193-01]` | `[x] CLOSED` | `tests/e2e` | Fix E2E post-interaction assertions and remove `isVisible()` guards |
| `[TASK-193-02]` | `[x] CLOSED` | `eslint` | Review and promote or fix the 24 warning-level lint rules hidden by `lint --quiet` |
| `[TASK-193-03]` | `[x] CLOSED` | `@katlux/showcase` | Fail build on Nuxt prerender errors to prevent production 404s |
| `[TASK-193-04]` | `[x] CLOSED` | `@katlux/mcp-workflow` | Strengthen the one task, one topic workflow gate beyond a size heuristic |
| `[TASK-193-05]` | `[x] CLOSED` | `todo/archive` | Clean up local machine links across 63 archived todo files |
| `[TASK-193-06]` | `[x] CLOSED` | `repository` | Remove committed `bundle-report.html` and prevent re-commit |

---

## 2. Scope & Requirements

See linked child tasks TASK-193-01 through TASK-193-06.

---

## 3. Notes

Split into single-concern child tasks TASK-193-01 through TASK-193-06 per One Task = One Concern policy.

---

## 4. Subtasks

- [x] **TASK-193-01**: Fix E2E post-interaction assertions and remove isVisible() guards (`[x] CLOSED`)
- [x] **TASK-193-02**: Fix ESLint config scoping bugs and promote low-volume correctness lint rules (Phase 1 of 24-rule audit) (`[x] CLOSED`)
- [x] **TASK-193-03**: Fail build on Nuxt prerender errors to prevent production 404s (`[x] CLOSED`)
- [x] **TASK-193-04**: Strengthen the one task, one topic workflow gate beyond a size heuristic (`[x] CLOSED`)
- [x] **TASK-193-05**: Clean up local machine links across 63 archived todo files (`[x] CLOSED`)
- [x] **TASK-193-06**: Remove committed bundle-report.html and prevent re-commit (`[x] CLOSED`)
- [x] **TASK-193-07**: Fix and promote ESLint import-hygiene rules (import/first, import/no-duplicates, consistent-type-imports) (`[x] CLOSED`)
- [x] **TASK-193-08**: Fix and promote ESLint control-flow, regex, and prefer-const rules (`[x] CLOSED`)
- [x] **TASK-193-09**: Fix and promote TypeScript type-safety lint rules (no-empty-object-type, no-unsafe-function-type, no-dynamic-delete) (`[x] CLOSED`)
- [x] **TASK-193-10**: Fix and promote @typescript-eslint/unified-signatures lint rule (`[x] CLOSED`)
- [x] **TASK-193-11**: Clean up and promote @typescript-eslint/no-unused-vars across workspace (`[x] CLOSED`)
- [x] **TASK-193-12**: Address @typescript-eslint/no-explicit-any debt and define test vs runtime lint policy (`[x] CLOSED`)
- [x] **TASK-193-13**: Eliminate no-explicit-any in @katlux/mcp-core and @katlux/mcp-helper runtime src (`[x] CLOSED`)
- [x] **TASK-193-14**: Eliminate no-explicit-any in @katlux/preset-modern runtime src (`[x] CLOSED`)
- [x] **TASK-193-15**: Eliminate no-explicit-any in @katlux/block-charts runtime src (`[x] CLOSED`)
- [x] **TASK-193-16**: Eliminate no-explicit-any in @katlux/providers CacheProvider and RequestProvider (`[x] CLOSED`)
- [x] **TASK-193-17**: Eliminate no-explicit-any in @katlux/providers types, utils, hydration, and declarations (`[x] CLOSED`)
- [x] **TASK-193-18**: Eliminate no-explicit-any in @katlux/providers DataProvider (`[x] CLOSED`)
- [x] **TASK-193-19**: Eliminate no-explicit-any in @katlux/providers EncryptionProvider core ciphers and helpers (`[x] CLOSED`)
- [x] **TASK-193-20**: Eliminate no-explicit-any in @katlux/providers EncryptionProvider keyManager, searchIndex, and reencrypt (`[x] CLOSED`)
- [x] **TASK-193-21**: Eliminate no-explicit-any in @katlux/toolkit types and composables (`[x] CLOSED`)
- [x] **TASK-193-22**: Eliminate no-explicit-any in @katlux/toolkit hydration, plugins, directives, server, and utils (`[x] CLOSED`)
- [x] **TASK-193-23**: Eliminate no-explicit-any in @katlux/toolkit data, tree, and gantt runtime components (`[x] CLOSED`)
- [x] **TASK-193-24**: Eliminate no-explicit-any in @katlux/toolkit form, tab, and overlay runtime components (`[x] CLOSED`)
- [x] **TASK-193-25**: Eliminate no-explicit-any in @katlux/toolkit default preset data, tree, and gantt components (`[x] CLOSED`)
- [x] **TASK-193-26**: Eliminate no-explicit-any in @katlux/toolkit default preset form and feedback components (`[x] CLOSED`)
- [x] **TASK-193-27**: Eliminate no-explicit-any in @katlux/showcase components, layouts, server, and utils (`[x] CLOSED`)
- [x] **TASK-193-28**: Eliminate no-explicit-any in @katlux/showcase component documentation pages (`[x] CLOSED`)
- [x] **TASK-193-29**: Eliminate no-explicit-any in @katlux/showcase blocks, providers, and presetting pages (`[x] CLOSED`)

---

## 5. Acceptance Criteria

- [x] Add post-interaction assertions to the 4 new e2e flows and remove forbidden if (await x.isVisible()) guards
- [x] Review and promote or fix the 24 warning-level lint rules hidden by lint --quiet (including no-unused-vars, no-empty, vue/no-dupe-keys)
- [x] Fail build on prerender errors so they do not become production 404s
- [x] Clean up local machine links in 63 archived files and remove committed bundle-report.html
