# [TASK-193-03] Fail build on Nuxt prerender errors to prevent production 404s

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/showcase
- **Type**: `Bugfix`
- **Parent Task**: `TASK-193`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-09T18:37:48.028Z
- **Updated**: 2026-12-10
- **Closed At**: 2026-12-10T23:26:33.518Z

---

## 1. Objective

Prerender errors in the Nuxt showcase build do not fail the build, resulting in broken routes and 404s in production.

---

## 2. Scope & Requirements

apps/showcase/nuxt.config.ts and any failing prerender routes

---

## 3. Notes

Enabled `nitro.prerender.failOnError: true` in `apps/showcase/nuxt.config.ts` and fixed the two broken links surfaced during prerendering (`/providers/types/IDataFilter` -> `/providers/interfaces/IDataFilter` and `/providers/classes/CacheProviderFactory` -> `/providers/cache/custom`). Verified `npm run build:showcase`, `npm run generate`, and `npm run ai:check` all pass with exit code 0.

---

## 4. Acceptance Criteria

- [x] Configure Nitro/Nuxt prerender options so prerender errors fail the build
- [x] Verify showcase build/generate completes with zero prerender errors or 404s
- [x] Verify npm run ai:check passes cleanly
