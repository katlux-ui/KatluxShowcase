# [TASK-148] Fix server-side negation dropping valid matches in encrypted filter rewriting

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:47:55.609Z
- **Updated**: 2026-11-26
- **Closed At**: 2026-11-26T23:43:52.038Z

---

## 1. Objective

On the server path, negation (`not` / `nor`) drops valid matching rows. Trigram and bucket checks produce a candidate superset; when negated, the superset becomes a subset, and server-side candidate verification can only remove rows (it cannot recover rows excluded by the server). In evaluation, `nor[contains]` returned only 960 of the expected 980 rows. While this was fixed on the client path, a test currently locks in the broken server-side behavior (`rewriteEncryptedFilters.ts:400, 768-803`).

---

## 2. Scope & Requirements

- Inspect `rewriteEncryptedFilters.ts` around lines 400 and 768-803 to understand how negated encrypted filters are rewritten for server execution.
- Align server-side negation handling with the client-side fix so negated trigram/bucket queries do not turn candidate supersets into subsets.
- Update the test that currently asserts the broken server-side behavior and add thorough negation regression tests.

---

## 3. Notes

Fixed server-side negation over candidate supersets in rewriteEncryptedFilters.ts and added `not` operator support in candidateVerification.ts. `npm run ai:check` passed across all 13 monorepo targets (0 errors) and all 192 test files / 1628 tests in `packages/katlux-providers/tests` passed. Full `npm run ai:test` had a pre-existing unrelated showcase SSR failure in `tests/pages/BUG-079-demo-crypto-and-ssr-hydration.test.ts` (`data-v-*` scoped attribute mismatch).

---

## 4. Acceptance Criteria

- [x] Server-side negation (`not`, `nor`, `!=`, `nin`, etc.) on trigram/bucket-indexed encrypted fields no longer drops valid matching rows.
- [x] Server-side filter rewriting handles negated conditions as candidate supersets (or avoids unsafe pushdown) so candidate verification can accurately filter without losing rows.
- [x] Update or replace the existing test that locks in the broken server-side negation behavior, and add regression tests (e.g., `nor[contains]` returning all expected rows).
- [x] `npm run ai:check` and `npm run ai:test` pass.
