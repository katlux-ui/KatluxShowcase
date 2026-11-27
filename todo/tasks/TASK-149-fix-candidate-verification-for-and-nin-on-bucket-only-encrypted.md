# [TASK-149] Fix candidate verification for != and nin on bucket-only encrypted fields

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:47:56.443Z
- **Updated**: 2026-11-26
- **Closed At**: 2026-11-26T23:56:16.156Z

---

## 1. Objective

For bucket-only encrypted fields, `!=` and `nin` queries return rows that should be excluded. The candidate verification step in `DataProvider/candidateVerification.ts:148-166` only activates for range, equality, and `in` operators; for negative operators (`!=`, `nin`), it does not distinguish between the excluded value and other values sharing the same bucket.

---

## 2. Scope & Requirements

- Inspect `DataProvider/candidateVerification.ts` around lines 148-166.
- Extend candidate verification to evaluate negative operators (`!=`, `nin`, and related negated comparisons) against decrypted values for bucket-only fields.
- Add unit tests verifying that `!=` and `nin` exclude matching rows even when they share a bucket with non-matching rows.

---

## 3. Notes

Extended `shouldPostVerifyServerFilter` to activate post-decryption verification for `!=` and `nin` (plus aliases) on bucket-indexed encrypted fields, and canonicalized filter operator aliases in `normalizeServerFilter` so `verifyServerCandidateRows` accurately evaluates aliases (`ne`, `!==`, `notIn`, `notin`). Verified with `npm run ai:check` (0 errors across all 13 targets) and `npm run ai:test -- packages/katlux-providers/tests` (193 files / 1,634 tests passed).

---

## 4. Acceptance Criteria

- [x] Candidate verification in `DataProvider/candidateVerification.ts` handles negative operators (`!=`, `nin`, etc.) on bucket-only encrypted fields.
- [x] Rows sharing a bucket with an excluded value are properly evaluated after decryption and excluded when they match the negated value.
- [x] Unit tests cover `!=` and `nin` on bucket-only fields with multiple distinct values in the same bucket.
- [x] `npm run ai:check` and `npm run ai:test` pass.
