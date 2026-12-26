# [TASK-287] Index-time k-anonymity check for shadow buckets (minimum bucket occupancy)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts`)
- **Type**: `Security Hardening`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T22:58:38.070Z
- **Updated**: 2026-12-26
- **Closed At**: 2026-12-26T00:27:52.816Z

---

## 1. Objective

The bucket-width floor is an absolute number (100) that ignores units and data distribution, so narrow buckets in sparse regions can still isolate single rows. Industry practice for bucketized searchable encryption is to bound leakage by bucket occupancy (k-anonymity), not only by width. Follow-up to the closed TASK-153 review.

---

## 2. Scope & Requirements

- Add optional `minBucketOccupancy` (k) to `rangeBucketPolicy`, evaluated while building the search index.
- Warn or throw (configurable) when any bucket holds fewer than k rows; keep it deterministic and cheap for large datasets.

---

## 3. Notes

Implemented optional index-time k-anonymity check (`minBucketOccupancy` and `minBucketOccupancyAction: 'warn' | 'throw'`) on `IRangeBucketPolicyOverride` and `IRangeBucketFieldPolicyRule` with strict validation (`ERR_BUCKET_OCCUPANCY_INVALID_CONFIG`), deterministic O(F + B) evaluation (`evaluateBucketOccupancy`, `CSearchIndex.validateBucketOccupancy()`, `CSearchIndex.indexRows()`, and `AEncryptedClientProvider` index builds) warning or throwing `ERR_BUCKET_OCCUPANCY_TOO_LOW`. Synced showcase docs, MCP manifests (`npm --workspace=@katlux/mcp-helper run build:manifests`), and `katlux-providers` searchable encryption skill. Verified with `npm run ai:check` (0 errors across all 13 monorepo targets) and `npm run ai:test` (533 test files / 3972 tests passed).

---

## 4. Acceptance Criteria

- [x] Optional `minBucketOccupancy` policy option is implemented and validated.
- [x] Buckets below the threshold trigger a warning or `ERR_BUCKET_OCCUPANCY_TOO_LOW` at index build time, configurable.
- [x] Tests cover sparse, dense, empty, and opt-out cases.
- [x] `npm run ai:check` and `npm run ai:test` pass.
