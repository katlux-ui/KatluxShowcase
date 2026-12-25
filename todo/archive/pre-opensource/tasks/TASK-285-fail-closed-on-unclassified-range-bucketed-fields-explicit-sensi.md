# [TASK-285] Fail closed on unclassified range-bucketed fields (explicit sensitivity required)

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/rangeBucketing.ts`)
- **Type**: `Security Hardening`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T22:58:31.740Z
- **Updated**: 2026-12-25
- **Closed At**: 2026-12-25T13:07:24.364Z

---

## 1. Objective

Range-bucket sensitivity opt-in and per-class floors only trigger when the field is declared via schema `sensitivity`/`fieldPolicies` or matches an English keyword list. A non-English or unusual field such as `tckn` (11-digit national ID) or `maas` with no declaration only receives the generic floor (`DEFAULT_MIN_BUCKET_STEP = 100`), which for an identifier is near exact-value leakage. The default is fail-open for unclassified fields. Follow-up to the closed TASK-153 review.

---

## 2. Scope & Requirements

- Design an explicit-classification contract: every range-bucketed field must declare `sensitivity: 'standard'` (or a class) or the config fails closed with a clear error (consider a `rangeBucketPolicy.requireClassification` switch, default on for new configs, with a documented migration/opt-out).
- Keep English keyword matching only as a defense-in-depth escalation, never as the sole trigger.
- Update `CSearchIndex`, `rewriteEncryptedFilters`, and direct `compute*Bucket` entry points consistently.
- Sync showcase docs, MCP manifests (rebuild with `npm --workspace=@katlux/mcp-helper run build:manifests`) and skill files.

---

## 3. Notes

Implemented fail-closed explicit sensitivity classification (ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD) across rangeBucketing.ts, CSearchIndex.ts, rewriteEncryptedFilters.ts, outboundFilter.ts, and services/types/encryption/search.ts with rangeBucketPolicy.requireClassification defaulting to true (and documented migration opt-out requireClassification: false emitting warnings while preserving universal floors and English defense-in-depth escalation). Synced showcase API pages, provider skills, and MCP manifests (rebuilt via npm --workspace=@katlux/mcp-helper run build:manifests). Verified with: npm run ai:check (passed across all 13 monorepo targets, 0 errors) and full unfiltered npm run ai:test (526/526 test files, 3887/3887 tests passed).

---

## 4. Acceptance Criteria

- [x] Unclassified range-bucketed fields (e.g. `tckn`, `maas`, `dogum_tarihi`) are rejected or require explicit `sensitivity` declaration, regardless of language.
- [x] Explicit `sensitivity: 'standard'` remains supported and documented as a conscious choice.
- [x] Regression tests cover declared, undeclared, and opt-out paths across all entry points.
- [x] Docs, MCP manifests and skills updated; `npm run ai:check` and `npm run ai:test` pass.
