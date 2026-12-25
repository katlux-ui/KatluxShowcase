# [TASK-287] Index-time k-anonymity check for shadow buckets (minimum bucket occupancy)

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts`)
- **Type**: `Security Hardening`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T22:58:38.070Z
- **Updated**: 2026-12-25

---

## 1. Objective

The bucket-width floor is an absolute number (100) that ignores units and data distribution, so narrow buckets in sparse regions can still isolate single rows. Industry practice for bucketized searchable encryption is to bound leakage by bucket occupancy (k-anonymity), not only by width. Follow-up to the closed TASK-153 review.

---

## 2. Scope & Requirements

- Add optional `minBucketOccupancy` (k) to `rangeBucketPolicy`, evaluated while building the search index.
- Warn or throw (configurable) when any bucket holds fewer than k rows; keep it deterministic and cheap for large datasets.

---

## 3. Notes

Deferred in post-opensource. Document as a known limitation in README.md / SECURITY.md before launch instead of forcing an index-time check now.

---

## 4. Acceptance Criteria

- [ ] Optional `minBucketOccupancy` policy option is implemented and validated.
- [ ] Buckets below the threshold trigger a warning or `ERR_BUCKET_OCCUPANCY_TOO_LOW` at index build time, configurable.
- [ ] Tests cover sparse, dense, empty, and opt-out cases.
- [ ] `npm run ai:check` and `npm run ai:test` pass.
