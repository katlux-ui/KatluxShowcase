# [TASK-286] Cap bucket count for open-ended stepped ranges and tidy bucket validation edge cases

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/rangeBucketing.ts`)
- **Type**: `Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T22:58:32.090Z
- **Updated**: 2026-12-25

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

Re-milestoned to pre-opensource (Batch B — Fail-Closed Transport, Token & Range Guardrails).

---

## 4. Acceptance Criteria

- [ ] Open-ended stepped configs cannot produce unbounded bucket counts without explicit `allowNarrowStep`.
- [ ] Tier configs with `NaN`/`Infinity` thresholds throw a clear validation error.
- [ ] Redundant validation branch removed without regressions.
- [ ] `npm run ai:check` and `npm run ai:test` pass.
