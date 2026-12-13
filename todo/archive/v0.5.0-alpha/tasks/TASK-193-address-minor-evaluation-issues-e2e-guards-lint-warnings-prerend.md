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
| `[TASK-193-01]` | `[ ] TODO` | `tests/e2e` | Fix E2E post-interaction assertions and remove `isVisible()` guards |
| `[TASK-193-02]` | `[ ] TODO` | `eslint` | Review and promote or fix the 24 warning-level lint rules hidden by `lint --quiet` |
| `[TASK-193-03]` | `[ ] TODO` | `@katlux/showcase` | Fail build on Nuxt prerender errors to prevent production 404s |
| `[TASK-193-04]` | `[ ] TODO` | `@katlux/mcp-workflow` | Strengthen the one task, one topic workflow gate beyond a size heuristic |
| `[TASK-193-05]` | `[ ] TODO` | `todo/archive` | Clean up local machine links across 63 archived todo files |
| `[TASK-193-06]` | `[ ] TODO` | `repository` | Remove committed `bundle-report.html` and prevent re-commit |

---

## 2. Scope & Requirements

See linked child tasks TASK-193-01 through TASK-193-06.

---

## 3. Notes

Split into single-concern child tasks TASK-193-01 through TASK-193-06 per One Task = One Concern policy.

---

## 4. Acceptance Criteria

- [x] Add post-interaction assertions to the 4 new e2e flows and remove forbidden if (await x.isVisible()) guards
- [x] Review and promote or fix the 24 warning-level lint rules hidden by lint --quiet (including no-unused-vars, no-empty, vue/no-dupe-keys)
- [x] Fail build on prerender errors so they do not become production 404s
- [x] Clean up local machine links in 63 archived files and remove committed bundle-report.html
