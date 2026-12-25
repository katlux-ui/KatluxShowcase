# [TASK-288] Fail loudly on legacy or untagged blind-index tokens at query time

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T23:02:15.770Z
- **Updated**: 2026-12-25

---

## 1. Objective

After the blind-index framing change to length-prefixed `lp1`, tokens stored in the old unframed format silently stop matching. A reader who has not re-indexed gets empty results with no error. Stored tokens need a scheme or version tag that is verified at query time, and legacy rows without a tag must produce an explicit error instead of an empty result.

---

## 2. Scope & Requirements

- Audit how `computeBlindIndexSchemeId`, `persistScheme` and token versions are persisted and read in `rewriteEncryptedFilters` and `reencryptField`.
- Make query-time handling of rows or filters with a missing or unknown scheme tag fail with a coded error (stale or unknown scheme) that points to `reencryptDataset`.
- Decide and document whether `framing` must be required once a second framing exists, or written into every stored token.
- Do not weaken existing tests.

---

## 3. Notes

Re-milestoned to pre-opensource (Batch B — Fail-Closed Transport, Token & Range Guardrails; normalized from 'post opensource').

---

## 4. Acceptance Criteria

- [ ] Test: legacy tokens without a scheme tag produce an explicit coded error, not an empty result.
- [ ] Test: a token with an unknown or mismatched scheme tag produces an explicit coded error.
- [ ] Error message points to the re-index path.
- [ ] Docs, MCP manifests and skill files are updated for the new behavior.
