# [TASK-125] Add Edge Cache routeRules for Read-Only Showcase DataProvider API Endpoints

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `apps/showcase` (`apps/showcase/nuxt.config.ts`, `apps/showcase/server/api/exampleDataList.get.ts`, `apps/showcase/server/api/treeDataList.get.ts`)
- **Type**: `Optimization`
- **Related Tasks**: TASK-123
- **Assignee**: Unassigned
- **Created At**: 2026-11-22T21:53:52.053Z
- **Updated**: 2026-11-24
- **Closed At**: 2026-11-24T12:45:11.758Z

---

## 1. Objective

Read-only showcase DataProvider endpoints (`apps/showcase/server/api/exampleDataList.get.ts` and `apps/showcase/server/api/treeDataList.get.ts`) currently return `Cache-Control: no-cache` and have no `routeRules` edge cache configuration in `apps/showcase/nuxt.config.ts`, causing every pagination, sort, filter, or batch request from showcase visitors to invoke a Cloudflare Pages Function and re-run 1,000-row generation, filtering, sorting, and ETag hashing on the Worker CPU.

---

## 2. Scope & Requirements

- 1. Add edge caching `routeRules` in `apps/showcase/nuxt.config.ts` and update cache headers in `apps/showcase/server/api/exampleDataList.get.ts` and `apps/showcase/server/api/treeDataList.get.ts` for read-only GET queries while preserving `bust` / hard-refresh query behavior for batch and cache demos.
- 2. Keep `apps/showcase/server/api/cache-demo.get.ts` and `apps/showcase/server/api/demoCryptoSession.get.ts` uncached at the CDN edge so interactive server cache and session key demos remain live.
- 3. Verify `apps/showcase/components/examples/datatable/DatatableBasicAndBatchExamples.vue` works seamlessly with prerendered pages and edge-cached API responses without duplicate initial fetches.

---

## 3. Acceptance Criteria

- [x] Configure `routeRules` and `Cache-Control` / ETag behavior for read-only demo API endpoints (`apps/showcase/server/api/exampleDataList.get.ts` and `apps/showcase/server/api/treeDataList.get.ts`) in `apps/showcase/nuxt.config.ts` so identical pagination/sort/filter queries can be served from edge cache without repeated Worker CPU execution
- [x] Ensure stateful interactive demo endpoints (`apps/showcase/server/api/cache-demo.get.ts` and `apps/showcase/server/api/demoCryptoSession.get.ts`) remain excluded from edge response caching so cache hit/miss/bust and key handshake demos work accurately
- [x] Audit `SSR: true` on `CAPIFlatClientDataProvider` and `CAPIFlatServerDataProvider` instances in `apps/showcase/components/examples/datatable/DatatableBasicAndBatchExamples.vue` so prerendered page loads and client hydration do not trigger duplicate API requests
