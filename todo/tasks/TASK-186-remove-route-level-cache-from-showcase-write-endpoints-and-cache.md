# [TASK-186] Remove route-level cache from showcase write endpoints and cache GET only

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:58:01.275Z
- **Updated**: 2026-11-26

---

## 1. Objective

In `apps/showcase/nuxt.config.ts:53-54`, the 1-hour route-level cache rule for `/api/exampleDataList` and `/api/treeDataList` also wraps `POST`/`PUT`/`DELETE` handlers on the same paths (`server/api/exampleDataList.{post,put,delete}.ts`) and is keyed only by URL.

Based on code inspection, write requests return 400 in Node, while in Workers the first write executes and subsequent writes within 1 hour return cached responses without executing; the list also remains stale for up to 1 hour after a write. No tests currently cover the CRUD demos.

Fix: Remove the route-level cache rule, cache only `GET` handlers, and add tests for the CRUD demos.

---

## 2. Scope & Requirements

apps/showcase/nuxt.config.ts, apps/showcase/server/api/exampleDataList.{post,put,delete}.ts, apps/showcase/server/api/treeDataList.*

---

## 3. Acceptance Criteria

- [ ] Remove route-level cache rule from apps/showcase/nuxt.config.ts:53-54 for /api/exampleDataList and /api/treeDataList
- [ ] Cache only GET handlers for those endpoints so POST/PUT/DELETE are never cached or rejected
- [ ] Add tests covering showcase CRUD demos
