# [BUG-121] buildEncryptedFilterRewriteOptions skips blindIndexFields and trigramFields when rangeBuckets is configured with hmacKey

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Bugfix / Security`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

In `buildEncryptedFilterRewriteOptions` (`packages/katlux-providers/services/DataProvider/outboundFilter.ts:111-122`), line 112 checks `if (!blindIndexFields[field] && !trigramFields[field] && !options.rangeBuckets?.[field])`. If a field has `rangeBuckets[field]` configured alongside `hmacKey`, `blindIndexFields[field]` and `trigramFields[field]` are not populated, so equality (`==`, `in`) or substring (`contains`) queries on that field cannot be rewritten to `_bidx` / `_trigrams` and throw `ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK`.

---

## 2. Scope & Requirements

- Populate `blindIndexFields` and `trigramFields` in `buildEncryptedFilterRewriteOptions` when `hmacKey` is present even if `options.rangeBuckets?.[field]` is also configured.

---

## 3. Acceptance Criteria

- [x] In `buildEncryptedFilterRewriteOptions` (`packages/katlux-providers/services/DataProvider/outboundFilter.ts:111-122`), remove `&& !options.rangeBuckets?.[field]` so that encrypted fields configured with both `hmacKey` and `rangeBuckets` receive default `blindIndexFields` (`${field}_bidx`) and `trigramFields` (`${field}_trigrams`) in addition to `rangeBuckets` (`${field}_bucket`), matching `CSearchIndex.indexRow`.
- [x] Add unit tests verifying that fields with both `hmacKey` and `rangeBuckets` rewrite equality, substring, and range filters appropriately.
