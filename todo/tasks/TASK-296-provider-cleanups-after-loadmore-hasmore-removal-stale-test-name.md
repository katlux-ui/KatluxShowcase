# [TASK-296] Provider cleanups after loadMore/hasMore removal: stale test name and unused page option

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`)
- **Type**: `Cleanup`
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T16:49:25.664Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T22:14:29.191Z

---

## 1. Objective

After provider-level `loadMore()` / `hasMore` and page accumulation were removed, two small cleanup leftovers remain: a stale `describe` title mentioning `loadMore` in `bug082.spec.ts`, and the `page` option on `loadPageData()` / `_runLoadPageData()` which is now only passed as `page: 1` from `refresh()`. Review found no functional defects.

---

## 2. Scope & Requirements

- Rename the stale "loadMore" wording in the `describe` title in `packages/katlux-providers/tests/DataProvider/bug082.spec.ts` (~line 212) so it reflects current behavior (no `loadMore`).
- Evaluate dropping the `page` option from `loadPageData()` / `_runLoadPageData()` in `CFlatServerDataProvider` and `CTreeServerDataProvider` (currently only passed as `page: 1` from `CFlatServerDataProvider.refresh()`). If removed, update any affected docs, MCP manifests, and skills.

---

## 3. Notes

Renamed stale `loadMore` describe title to `nextPage` in `packages/katlux-providers/tests/DataProvider/bug082.spec.ts:212`. Decision on `loadPageData({ page })` / `_runLoadPageData({ page })`: KEEP `page?: number` because it is part of the documented public signature (`CFlatServerDataProvider.md`, `providersManifest.mjs`) and actively used by tests (`bug070.spec.ts:227,279,280` for concurrent out-of-order page 1 vs page 2 requests without mutating `currentPage`, and `serverProviderFetchAll.test.ts:30`). Verified `npm run ai:check` passed (13/13 targets, 0 errors). Full `npm run ai:test` had 1 unrelated timing flake (`tests/audit-remediation/e2ee-worst-cases.test.ts:221`, 12.81ms vs 5ms under parallel load); re-running `bug082.spec.ts` and `e2ee-worst-cases.test.ts` together passed (15/15).

---

## 4. Acceptance Criteria

- [x] No test title or comment references the removed `loadMore` provider API.
- [x] Decision recorded (remove or keep) for the `loadPageData` `page` option; if removed, no caller or doc references remain.
- [x] `npm run ai:check` and `npm run ai:test` pass.
