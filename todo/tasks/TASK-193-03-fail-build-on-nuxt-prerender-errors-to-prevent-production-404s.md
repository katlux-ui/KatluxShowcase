# [TASK-193-03] Fail build on Nuxt prerender errors to prevent production 404s

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/showcase
- **Type**: `Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-09T18:37:48.028Z

---

## 1. Objective

Prerender errors in the Nuxt showcase build do not fail the build, resulting in broken routes and 404s in production.

---

## 2. Scope & Requirements

apps/showcase/nuxt.config.ts and any failing prerender routes

---

## 3. Acceptance Criteria

- [ ] Configure Nitro/Nuxt prerender options so prerender errors fail the build
- [ ] Verify showcase build/generate completes with zero prerender errors or 404s
- [ ] Verify npm run ai:check passes cleanly
