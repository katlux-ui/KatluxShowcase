# [TASK-152] Unify numeric value parsing between range bucketing and filter verification

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:47:58.975Z
- **Updated**: 2026-11-26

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

## 3. Acceptance Criteria

- [ ] `rangeBucketing.ts` and `utils/filterLogic.ts` use a unified/consistent numeric parsing strategy.
- [ ] Formatted numbers such as `'$100,000'`, `'1.234,56'`, and `'1e5'` are parsed identically during bucketing and candidate verification so matching rows are never dropped.
- [ ] Unit tests cover currency symbols, thousand/decimal separators, and scientific notation across both bucketing and verification.
- [ ] `npm run ai:check` and `npm run ai:test` pass.
