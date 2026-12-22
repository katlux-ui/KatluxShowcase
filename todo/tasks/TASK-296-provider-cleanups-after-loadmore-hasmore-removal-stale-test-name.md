# [TASK-296] Provider cleanups after loadMore/hasMore removal: stale test name and unused page option

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`)
- **Type**: `Cleanup`
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T16:49:25.664Z

---

## 1. Objective

After provider-level `loadMore()` / `hasMore` and page accumulation were removed, two small cleanup leftovers remain: a stale `describe` title mentioning `loadMore` in `bug082.spec.ts`, and the `page` option on `loadPageData()` / `_runLoadPageData()` which is now only passed as `page: 1` from `refresh()`. Review found no functional defects.

---

## 2. Scope & Requirements

- Rename the stale "loadMore" wording in the `describe` title in `packages/katlux-providers/tests/DataProvider/bug082.spec.ts` (~line 212) so it reflects current behavior (no `loadMore`).
- Evaluate dropping the `page` option from `loadPageData()` / `_runLoadPageData()` in `CFlatServerDataProvider` and `CTreeServerDataProvider` (currently only passed as `page: 1` from `CFlatServerDataProvider.refresh()`). If removed, update any affected docs, MCP manifests, and skills.

---

## 3. Acceptance Criteria

- [ ] No test title or comment references the removed `loadMore` provider API.
- [ ] Decision recorded (remove or keep) for the `loadPageData` `page` option; if removed, no caller or doc references remain.
- [ ] `npm run ai:check` and `npm run ai:test` pass.
