# [TASK-286] Cap bucket count for open-ended stepped ranges and tidy bucket validation edge cases

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/rangeBucketing.ts`)
- **Type**: `Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T22:58:32.090Z
- **Updated**: 2026-12-25
- **Closed At**: 2026-12-25T17:59:19.295Z

---

## 1. Objective

In `validateRangeBucketConfig` the maximum-bucket-count cap only applies when both lower and upper bounds (`min`/`max` or `floor`/`ceiling`) are configured; open-ended stepped ranges are limited only by the width floor. Also, the `rawStep <= 1` branch is redundant with the width floor, and tier thresholds containing `NaN`/non-finite values are not filtered before sorting. Follow-up to the closed TASK-153 review.

---

## 2. Scope & Requirements

- Define a safe behavior for unbounded stepped ranges (require bounds, or enforce observed-domain bucket cap at index time).
- Reject or filter non-finite tier thresholds with a clear error.
- Remove the redundant `rawStep <= 1` branch while preserving error messages covered by tests.
- Add regression tests; sync docs, MCP manifests and skills if behavior changes.

---

## 3. Notes

Enforced effective maxBucketCount (default 200) on open-ended stepped configs at index time (CSearchIndex distinct count + observed domain span, propagating ERR_BUCKET_STEP_TOO_NARROW through indexRows and AEncryptedClientProvider.indexPreEncryptedRows) and at query resolution time (resolveBucketsForRange, resolveBucketsForRangeWithCap, rewriteEncryptedFilters, and validateObservedSteppedBuckets on knownBuckets) unless allowNarrowStep: true is set. Rejected non-finite tier/threshold values (NaN, Infinity, -Infinity, non-numbers) with ERR_BUCKET_INVALID_THRESHOLDS before sorting and before length < 2 early return, and filtered non-finite entries in unchecked tier helpers. Removed the redundant rawStep <= 1 branch by folding the 1:1 single-value detail into the single rawStep < effectiveMinStep check. Added positive/negative unit tests in packages/katlux-providers/tests/EncryptionProvider/rangeBucketing.cap-and-validation.spec.ts and synced showcase docs, MCP manifests (built via build:manifests), and skill files. Verification: npm run ai:check passed across all 13 monorepo targets (0 errors); npm run ai:test passed (531 test files, 3946 tests passed).

---

## 4. Acceptance Criteria

- [x] Open-ended stepped configs cannot produce unbounded bucket counts without explicit `allowNarrowStep`.
- [x] Tier configs with `NaN`/`Infinity` thresholds throw a clear validation error.
- [x] Redundant validation branch removed without regressions.
- [x] `npm run ai:check` and `npm run ai:test` pass.
