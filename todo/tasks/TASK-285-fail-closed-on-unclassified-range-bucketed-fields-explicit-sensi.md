# [TASK-285] Fail closed on unclassified range-bucketed fields (explicit sensitivity required)

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/rangeBucketing.ts`)
- **Type**: `Security Hardening`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T22:58:31.740Z
- **Updated**: 2026-12-25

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

Re-milestoned to pre-opensource (Batch B — Fail-Closed Transport, Token & Range Guardrails).

---

## 4. Acceptance Criteria

- [ ] Unclassified range-bucketed fields (e.g. `tckn`, `maas`, `dogum_tarihi`) are rejected or require explicit `sensitivity` declaration, regardless of language.
- [ ] Explicit `sensitivity: 'standard'` remains supported and documented as a conscious choice.
- [ ] Regression tests cover declared, undeclared, and opt-out paths across all entry points.
- [ ] Docs, MCP manifests and skills updated; `npm run ai:check` and `npm run ai:test` pass.
