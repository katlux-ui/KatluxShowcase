# [TASK-231] Optional: Add Nitro GET-only caching and reduce cold-start CPU in showcase API handlers

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.6.0-alpha`
- **Type**: `task`
- **Assignee**: Unassigned
- **Created At**: 2026-12-02T10:23:16.274Z
- **Updated**: 2026-12-22

---

## 1. Objective

Optional optimization to consider if we receive CPU or compute-usage warnings from the cloud provider on showcase API endpoints. After removing route-level cache rules from /api/exampleDataList and /api/treeDataList, cold-start GET misses regenerate 1,000 rows in exampleDataList.get.ts and bypass Nitro-level response caching. Wrapping only the GET handlers in defineCachedEventHandler (with bust bypass) and/or reducing cold-start data generation can further lower serverless CPU usage without affecting POST/PUT/DELETE writes.

---

## 2. Scope & Requirements

apps/showcase/server/api/exampleDataList.get.ts, apps/showcase/server/api/treeDataList.get.ts, apps/showcase/tests/server/crudEndpoints.spec.ts

---

## 3. Acceptance Criteria

- [ ] Wrap exampleDataList.get.ts and treeDataList.get.ts with defineCachedEventHandler (GET-only, with bust query bypass) so POST/PUT/DELETE remain uncached
- [ ] Reduce cold-start CPU work in exampleDataList.get.ts (e.g. pre-generated or smaller default dataset)
- [ ] Verify CRUD and GET-only caching tests continue to pass
