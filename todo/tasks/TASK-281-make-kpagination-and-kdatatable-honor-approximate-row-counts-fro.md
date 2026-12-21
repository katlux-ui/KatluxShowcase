# [TASK-281] Make KPagination and KDatatable honor approximate row counts from server providers

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/components/KPagination/**`, `KDatatable/**`, `composables/useDataProvider.ts`)
- **Type**: `Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T22:33:30.009Z
- **Updated**: 2026-12-21

---

## 1. Objective

Server providers with encrypted candidate verification expose `rowCount` as an upper bound and describe it via `rowCountMeta` (`accuracy`, `verifiedCount`, `upperBound`, `hasMore`, `refillCapped`). The UI ignores this metadata: `KPagination.logic.ts` computes `totalPages` from `rowCount` alone, treating the upper bound as an exact total. Result: inflated page counts, clicking the last page yields empty/short pages, and the total visibly shrinks (e.g. 137 -> 46 -> 22) as rows are verified. A capped refill is indistinguishable from end-of-data. Only `useDataProvider.ts` and `types.ts` in the toolkit reference `rowCountMeta`; no component consumes it.

---

## 2. Scope & Requirements

- Expose `rowCountMeta` through `useDataProvider` to KPagination/KDatatable/KDataIterator/KTreeView where applicable.
- KPagination: when `accuracy === 'approximate'`, show `N+`/`about N`, drive Next from `hasMore`, hide or limit numbered page buttons and the Last button, and switch to exact page count once `accuracy === 'exact'`.
- Handle a short page when `refillCapped` is true (offer to continue loading rather than implying end of data).
- Keep exact-count behavior unchanged for providers without `rowCountMeta` (null).
- Update preset templates and `KPagination` types for the new props/slots.
- Add component tests (approximate -> exact, hasMore Next, hidden Last, capped refill, null meta regression).
- Sync docs, MCP manifests (`npm --workspace=@katlux/mcp-helper run build:manifests`) and skills per project rules.

---

## 3. Notes

Provider side (CFlatServerDataProvider/CTreeServerDataProvider verified stream, bounded refill, rowCountMeta) is already implemented and tested; this task is UI-only. TASK-280 (docs example) should follow this task.

---

## 4. Acceptance Criteria

- [ ] With an approximate total, KPagination never shows a fixed last page or enabled Last button that can lead to an empty page.
- [ ] Approximate totals are visibly labeled (e.g. `N+`) and become exact when the stream is exhausted.
- [ ] Next stays enabled while `hasMore` is true; a capped refill (`refillCapped`) is surfaced instead of being treated as end of data.
- [ ] Providers without `rowCountMeta` behave exactly as before (regression test).
- [ ] Component tests cover the above and `npm run ai:test` and `npm run ai:check` pass.
- [ ] Showcase docs, MCP manifests and skill files are updated.
