# [TASK-288] Fail loudly on legacy or untagged blind-index tokens at query time

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T23:02:15.770Z
- **Updated**: 2026-12-25
- **Closed At**: 2026-12-25T13:46:11.666Z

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

Implemented fail-closed blind-index scheme and version-tag verification at query time across CSearchIndex, rewriteEncryptedFilters, CKeyManager, outboundFilter, and reencryptField:
- Added coded scheme validation primitives (`parseBlindIndexSchemeId`, `assertValidBlindIndexSchemeId`, `verifyRowBlindIndexScheme`, `extractBlindIndexTokenTag`) emitting `ERR_BIDX_SCHEME_MISSING`, `ERR_BIDX_SCHEME_UNKNOWN`, and `ERR_BIDX_SCHEME_MISMATCH` with explicit `reencryptDataset` / `reencryptBatch` re-index guidance.
- Made `persistScheme` default to `true` in `reencryptField` so re-indexed rows automatically persist `*_bidx_scheme` / `*_trigrams_scheme` and `isFieldBlindIndexStale` flags legacy untagged rows.
- Updated `CSearchIndex` + `searchIndexEvaluator` to validate precomputed encrypted rows' scheme columns and inline version tags and throw coded errors at query time instead of returning silent empty results (with explicit `allowUntaggedLegacyTokens: true` migration opt-out for missing scheme tags only; unknown/mismatched schemes always fail closed).
- Hardened `rewriteEncryptedFilters` (top-level and per-field `expectedTokenScheme`, `persistedTokenScheme`, `requireTokenScheme`, and `framing` validation) and forwarded new options in `buildEncryptedFilterRewriteOptions` and `AEncryptedClientProvider`.
- Documented the framing evolution policy (once a second framing exists beyond `'lp1'`, `framing` must become required or written directly into every stored token prefix alongside mandatory query-time verification).
- Synced showcase docs, MCP manifests (rebuilt via `npm --workspace=@katlux/mcp-helper run build:manifests`), and skill files.
- Verified: `npm --workspace=@katlux/mcp-helper run build:manifests` (pass), `npm run ai:check` (0 errors across 13 targets), `npm run ai:test` (527/527 test files, 3897/3897 tests passed).

---

## 4. Acceptance Criteria

- [x] Test: legacy tokens without a scheme tag produce an explicit coded error, not an empty result.
- [x] Test: a token with an unknown or mismatched scheme tag produces an explicit coded error.
- [x] Error message points to the re-index path.
- [x] Docs, MCP manifests and skill files are updated for the new behavior.
