# [TASK-148] Fix server-side negation dropping valid matches in encrypted filter rewriting

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:47:55.609Z
- **Updated**: 2026-11-26

---

## 1. Objective

On the server path, negation (`not` / `nor`) drops valid matching rows. Trigram and bucket checks produce a candidate superset; when negated, the superset becomes a subset, and server-side candidate verification can only remove rows (it cannot recover rows excluded by the server). In evaluation, `nor[contains]` returned only 960 of the expected 980 rows. While this was fixed on the client path, a test currently locks in the broken server-side behavior (`rewriteEncryptedFilters.ts:400, 768-803`).

---

## 2. Scope & Requirements

- Inspect `rewriteEncryptedFilters.ts` around lines 400 and 768-803 to understand how negated encrypted filters are rewritten for server execution.
- Align server-side negation handling with the client-side fix so negated trigram/bucket queries do not turn candidate supersets into subsets.
- Update the test that currently asserts the broken server-side behavior and add thorough negation regression tests.

---

## 3. Acceptance Criteria

- [ ] Server-side negation (`not`, `nor`, `!=`, `nin`, etc.) on trigram/bucket-indexed encrypted fields no longer drops valid matching rows.
- [ ] Server-side filter rewriting handles negated conditions as candidate supersets (or avoids unsafe pushdown) so candidate verification can accurately filter without losing rows.
- [ ] Update or replace the existing test that locks in the broken server-side negation behavior, and add regression tests (e.g., `nor[contains]` returning all expected rows).
- [ ] `npm run ai:check` and `npm run ai:test` pass.
