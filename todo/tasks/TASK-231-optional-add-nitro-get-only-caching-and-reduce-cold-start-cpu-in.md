# [TASK-231] Optional: Add Nitro GET-only caching and reduce cold-start CPU in showcase API handlers

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.6.0-alpha`
- **Type**: `task`
- **Assignee**: Unassigned
- **Created At**: 2026-12-02T10:23:16.274Z
- **Updated**: 2026-12-23
- **Closed At**: 2026-12-23T14:44:41.732Z

---

## 1. Objective

Optional optimization to consider if we receive CPU or compute-usage warnings from the cloud provider on showcase API endpoints. After removing route-level cache rules from /api/exampleDataList and /api/treeDataList, cold-start GET misses regenerate 1,000 rows in exampleDataList.get.ts and bypass Nitro-level response caching. Wrapping only the GET handlers in defineCachedEventHandler (with bust bypass) and/or reducing cold-start data generation can further lower serverless CPU usage without affecting POST/PUT/DELETE writes.

---

## 2. Scope & Requirements

apps/showcase/server/api/exampleDataList.get.ts, apps/showcase/server/api/treeDataList.get.ts, apps/showcase/tests/server/crudEndpoints.spec.ts

---

## 3. Notes

Implementation and CRUD/GET-only caching verification passed (crudEndpoints.spec.ts: 13/13 passed; npm run ai:check: 0 errors across all 13 monorepo targets). Left in IN PROGRESS because the full npm run ai:test run hit 2 unrelated pre-existing failures in packages/katlux-mcp-core/tests/binEntrypoints.spec.ts (missing 'startServer' export from @katlux/mcp-core dist).

---

## 4. Notes

Completed and verified: Nitro GET-only caching (defineCachedEventHandler with api group, normalized query keys preserving sortList order, bust bypass, non-GET bypass), mutation cache invalidation across POST/PUT/DELETE handlers, lazy cold-start initialization (DEFAULT_ROW_COUNT reduced from 1000 to 200 with deterministic Alice Anderson at id 1 and Aaron Adams at id 2), and expanded unit tests in crudEndpoints.spec.ts (13/13 passed). Rebuilt stale @katlux/mcp-core dist to fix unrelated binEntrypoints.spec.ts failures (7/7 passed). Verified npm run ai:check (0 errors across all 13 monorepo targets) and full npm run ai:test (522/522 files, 3832/3832 tests passed).

---

## 5. Acceptance Criteria

- [x] Wrap exampleDataList.get.ts and treeDataList.get.ts with defineCachedEventHandler (GET-only, with bust query bypass) so POST/PUT/DELETE remain uncached
- [x] Reduce cold-start CPU work in exampleDataList.get.ts (e.g. pre-generated or smaller default dataset)
- [x] Verify CRUD and GET-only caching tests continue to pass
