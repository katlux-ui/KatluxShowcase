# [BUG-093] Range Bucket Resolver Soundness, Sensitive-Field Leakage Policy, Trigram Keyring Guard & Searchable Encryption Docs Sync

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/rangeBucketing.ts`, `rewriteEncryptedFilters.ts`, `packages/katlux-providers/services/types/encryption/search.ts`, `.agents/skills/katlux-providers/providers/encryption-searchable.md`, `encryption-threat-model.md`)
- **Type**: `Bugfix / Security`
- **Related Tasks**: TASK-079
- **Assignee**: Unassigned
- **Updated**: 2026-11-18

---

## 1. Objective

1. **Range Bucket Resolver Without `knownBuckets`: Silent Truncation Windows & Wrong `!=`/`nin` (`rangeBucketing.ts:771-958`, `rewriteEncryptedFilters.ts`)**:
   - Stepped open-ended `>`/`>=`/`<`/`<=` without `max`/`ceiling`/`min`/`floor` silently emits only `DEFAULT_MAX_STEPS = 50` buckets, dropping rows beyond 50 steps.
   - Date open-ended `>`/`>=`/`<`/`<=` without `maxDate`/`minDate` caps at ±5 years and 60 buckets (`granularity: 'day'` covers only 60 days).
   - Date `!=`/`nin` (no `knownBuckets`) and stepped `nin` with array value return an empty set -> `<col>_bucket IN []` (eliminating all rows). Stepped `!=` without `knownBuckets` returns only a 50-bucket window around the target.
2. **Trigram Keyring Missing-Key Guard (`rewriteEncryptedFilters.ts:237-289`, consolidated from `DEBT-050`)**:
   - If a `search-only` kid has no key object, the rewriter `continue`s leaving `kidTokensMap` without the kid and builds the branch with `?? []` -> `contains []`, which array containment (`@>`) treats as matching **every row**.
3. **Sensitive-Field Range Bucket Leakage Policy (`rangeBucketing.ts:14-35, 59-166`, consolidated from `DEBT-051`)**:
   - The sensitive-field do-not-use list (`salary`, `age`, `birthDate`, `dob`) is currently warn-only, lacks per-class floors (100 is too weak for salary/age; `dob` with `'month'` granularity gives no warning), and skips field-name checks on direct `computeSteppedBucket`/`computeTierBucket` entry points.
4. **Searchable Encryption Documentation Drift (`encryption-searchable.md`, `encryption-threat-model.md`, consolidated from `DEBT-050` & `DEBT-051`)**:
   - `encryption-searchable.md` §4–§6 still shows a flattened trigram array and single-array `@> $1` SQL instead of per-kid `OR`, stale `salary >= 82000` output, stepped salary bucket recipes that contradict §3's do-not-use rule, and omits the `parseDateValue` epoch seconds/ms (`|v| < 1e10`) heuristic note.

---

## 2. Scope & Requirements

- 1. Enforce a sound-or-throw contract in `resolveBucketsForRangeUnchecked`: return a complete candidate bucket set or throw `ERR_BUCKET_RANGE_UNBOUNDED`, make `!=`/`nin` return all buckets (never `IN []`), and remove silent 50-step / 5-year / 60-bucket truncation.
- 2. Guard `rewriteEncryptedFilters` and `validateBlindIndexKeyring` so any `searchKids` entry without a key throws `ERR_BIDX_KEYRING_INVALID` instead of emitting `contains []`.
- 3. Enforce `rangeBucketPolicy` per-class floors and throw `ERR_RANGE_BUCKET_SENSITIVE_FIELD` by default for sensitive fields unless `allowSensitiveBucket: true` is passed, validating with field names across all entry points.
- 4. Update `encryption-searchable.md` §3–§6, `encryption-threat-model.md`, and `rangeBucketing.ts` JSDoc to match actual behavior and policy.

---

## 3. Notes

Re-evaluation 2026-11-18 (items 1 & 8 of the Turkish evaluation). Status: PARTIALLY SOLVED by BUG-066 (empty set removed, tier configs complete, knownBuckets path correct) — remaining defects are the unsound truncation windows and the date/`nin` empty-set paths listed above. Do not re-introduce a plaintext fallback.

---

## 4. Notes

Implemented sound-or-throw range bucket resolution (`ERR_BUCKET_RANGE_UNBOUNDED`), `!=`/`nin` bucket-only handling without `IN []`, `ERR_BIDX_KEYRING_INVALID` guard in `rewriteEncryptedFilters` trigrams, `RANGE_BUCKET_POLICY` (`ERR_RANGE_BUCKET_SENSITIVE_FIELD` + per-class floors across all entry points), and synced `encryption-searchable.md` / `encryption-threat-model.md`. Verified `packages/katlux-providers/` (106 files, 1179 tests passing). `npm run ai:check` passed on root, `@katlux/providers`, and `@katlux/mcp-*`, with 2 pre-existing unrelated errors in `@katlux/showcase` (`KGantt.logic.spec.ts`, `useKatluxForm.spec.ts`).

---

## 5. Acceptance Criteria

- [x] Open-ended range queries on stepped/date buckets either return a complete candidate set or throw a typed, documented error; no hidden 50-step / 5-year / 60-bucket truncation remains.
- [x] `!=` and `nin` (scalar and array) on bucket-only stepped, tier and date fields resolve to all buckets (or no server predicate) with and without `knownBuckets`.
- [x] `rewriteEncryptedFilters` never produces `IN []` on a bucket column for satisfiable filters (invariant test).
- [x] Regression tests cover every case listed in the problem statement and pass in `npm run ai:test`.
- [x] `encryption-searchable.md` example output and requirements for open-ended ranges match actual behavior.
