# [TASK-193] Address minor evaluation issues (e2e guards, lint warnings, prerender errors, archive links, bundle-report.html)

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:58:06.715Z
- **Updated**: 2026-11-26

---

## 1. Objective

Address minor evaluation findings:
1. 4 of 6 new e2e flows assert nothing after interaction and use forbidden `if (await x.isVisible())` guards.
2. 24 lint rules are set to warning level and hidden by `lint --quiet` (including `no-unused-vars`, `no-empty`, `vue/no-dupe-keys`).
3. Prerender errors do not fail the build, resulting in 404s in production.
4. The "one task, one topic" gate is only a size heuristic.
5. 63 archived files contain local machine links.
6. `bundle-report.html` is still committed in the repository.

---

## 2. Scope & Requirements

e2e tests, eslint config, nuxt prerender config, todo/archive, bundle-report.html

---

## 3. Acceptance Criteria

- [ ] Add post-interaction assertions to the 4 new e2e flows and remove forbidden if (await x.isVisible()) guards
- [ ] Review and promote or fix the 24 warning-level lint rules hidden by lint --quiet (including no-unused-vars, no-empty, vue/no-dupe-keys)
- [ ] Fail build on prerender errors so they do not become production 404s
- [ ] Clean up local machine links in 63 archived files and remove committed bundle-report.html
