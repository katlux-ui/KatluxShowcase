# [TASK-280] Add live example for approximate row counts and candidate verification on server-side provider docs

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: Showcase docs (`apps/showcase/pages/providers/data/flat-server-side.vue`, `flat-api-server-side.vue`, `apps/showcase/pages/providers/encryption/**`)
- **Type**: `Feature`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T22:33:20.643Z
- **Updated**: 2026-12-21

---

## 1. Objective

The provider documentation pages only list `rowCountMeta` / `isRowCountApproximate` as property-table rows. There is no live, runnable example showing encrypted server pagination with post-decryption candidate verification: a `!=` / `nin` filter on a bucket-only field, `maxCandidateRefillPages`, approximate vs exact totals, and how the pagination UI behaves. Users cannot see or try the behavior.

---

## 2. Scope & Requirements

- Add an example section with a live KDatatable/KPagination bound to an encrypted server provider (CAPIFlatServerDataProvider) using bucket-only fields.
- Provide controls to apply `!=` and `nin` filters and to change `maxCandidateRefillPages`.
- Display `rowCountMeta` live (accuracy, verifiedCount, upperBound, hasMore, refillCapped, refillPagesFetched) next to the table.
- Include a code tab with the provider setup and a short explanation of the trade-off (bounded refills vs accurate totals).
- Make sure the showcase server endpoint supports the filter/bucket configuration needed for the demo.
- Sync MCP manifests and skill files per project rules; do not reference internal task IDs in public pages.

---

## 3. Notes

Should be implemented after the KPagination/KDatatable approximate-count task so the example shows the final UI behavior. Existing coverage: property-table rows only.

---

## 4. Acceptance Criteria

- [ ] Docs page contains a runnable example demonstrating `!=` and `nin` on a bucket-only encrypted field with correct results.
- [ ] Example shows approximate totals becoming exact and surfaces `refillCapped`.
- [ ] Example uses the approximate-aware pagination UI (depends on the pagination fix).
- [ ] Pug template + Tabs conventions followed; no `node_modules` or internal task IDs referenced.
- [ ] Page test added/updated, MCP manifests rebuilt, skills updated, `npm run ai:test` and `npm run ai:check` pass.
