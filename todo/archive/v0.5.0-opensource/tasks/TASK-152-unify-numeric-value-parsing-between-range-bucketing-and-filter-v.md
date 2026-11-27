# [TASK-152] Unify numeric value parsing between range bucketing and filter verification

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:47:58.975Z
- **Updated**: 2026-11-27
- **Closed At**: 2026-11-27T01:04:14.312Z

---

## 1. Objective

Range bucketing and candidate verification parse numeric values differently:
- `'$100,000'` is bucketed as `100000` in `rangeBucketing.ts:261-323`, but candidate verification in `utils/filterLogic.ts:125-156` does not recognize it as a number, causing the row to be dropped.
- Similar mismatches occur for `'1.234,56'` and `'1e5'`.

---

## 2. Scope & Requirements

- Inspect `rangeBucketing.ts:261-323` and `utils/filterLogic.ts:125-156`.
- Extract or share a single numeric normalization/parsing helper used by both range bucketing and filter verification.
- Add unit tests for currency strings, European/US number formatting, and scientific notation.

---

## 3. Notes

Elevated from `post-opensource` to `v0.5.0-opensource` (Wave 4 — SSE Query Capability Matrix) to prevent silent row drops on formatted numeric strings across range bucketing and candidate verification.

---

## 4. Notes

Extracted shared `parseNumericValue` helper in `packages/katlux-providers/services/utils/numericParsing.ts` and wired both `rangeBucketing.ts` and `utils/filterLogic.ts` to use it. Verified `npm run ai:check` passes across all 13 monorepo targets (0 errors), all `@katlux/providers` tests pass, and 3,148/3,150 total unit tests pass. Left criterion [3] unchecked and status `[~] IN PROGRESS` solely due to 2 pre-existing unrelated failures on HEAD in `tests/pages/BUG-079-demo-crypto-and-ssr-hydration.test.ts:155` and `packages/katlux-mcp-core/tests/inspectProject.vueAndI18n.spec.ts:133`.

---

## 5. Notes

Extracted shared `parseNumericValue` helper in `packages/katlux-providers/services/utils/numericParsing.ts` and wired both `rangeBucketing.ts` and `utils/filterLogic.ts` to use it. Verified `npm run ai:check` passes across all 13 monorepo targets (0 errors) and full unit test suite passes (453/453 files, 3,158/3,158 tests; resolved the 2 pre-existing unrelated failures via TASK-218 and TASK-219).

---

## 6. Acceptance Criteria

- [x] `rangeBucketing.ts` and `utils/filterLogic.ts` use a unified/consistent numeric parsing strategy.
- [x] Formatted numbers such as `'$100,000'`, `'1.234,56'`, and `'1e5'` are parsed identically during bucketing and candidate verification so matching rows are never dropped.
- [x] Unit tests cover currency symbols, thousand/decimal separators, and scientific notation across both bucketing and verification.
- [x] `npm run ai:check` and `npm run ai:test` pass.
