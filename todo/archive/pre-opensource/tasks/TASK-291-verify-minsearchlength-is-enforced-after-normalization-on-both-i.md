# [TASK-291] Verify minSearchLength is enforced after normalization on both index and query paths

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Verification`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T11:25:39.287Z
- **Updated**: 2026-12-25
- **Closed At**: 2026-12-25T17:21:05.288Z

---

## 1. Objective

`extractTrigrams` normalizes before checking length, but it was not confirmed that the query-side `minSearchLength` (default 3) check in the search index and in `rewriteEncryptedFilters` also runs after normalization (NFKC, case folding, locale folding, ASCII fold, custom normalizer). If the limit is applied to the raw input, strings like padded whitespace or characters that normalize to fewer or more characters can bypass or wrongly trip the limit.

---

## 2. Scope & Requirements

- Trace every place `minSearchLength` is read or enforced (index build, query rewrite, client search) and confirm it uses the normalized term.
- Test edge cases: leading/trailing whitespace, characters that expand or contract under normalization (for example Turkish dotted/dotless i, ligatures, full-width forms), and ASCII folding.
- Decide the behavior for terms of exactly 3 normalized characters and for terms shorter than the limit (reject vs. empty result) and keep it consistent.
- IMPORTANT: if any behavior or usage changes, the showcase documentation pages (`apps/showcase/pages/**`), MCP manifests (`packages/katlux-mcp-helper/scripts/manifests/**`, then rebuild with `npm --workspace=@katlux/mcp-helper run build:manifests`) and skill files (`.agents/skills/**`) MUST be updated accordingly.

---

## 3. Notes

Verified and unified post-normalization `minSearchLength` enforcement (default 3, effective floor 3) across index build (`extractTrigrams`), server query rewrite (`rewriteEncryptedFilters`, `outboundFilter`), server post-verification (`shouldPostVerifyServerFilter`), client search (`CSearchIndex`, `searchIndexEvaluator`, `filterRequiresPostVerification`), and decrypted-cache filtering (`hasUnindexedEncryptedFilter` in `paginationBatchHelpers`). Added unit tests in `CSearchIndex.minSearchLength.spec.ts` and `paginationBatchHelpers.spec.ts`, updated showcase docs, MCP manifests (rebuilt), and skills. Verified via `npm --workspace=@katlux/mcp-helper run build:manifests`, `npm run ai:check` (13/13 targets, 0 errors), and `npm run ai:test` (530/530 files, 3935/3935 tests passed).

---

## 4. Acceptance Criteria

- [x] All enforcement points confirmed to use the normalized term, or fixed.
- [x] Tests cover whitespace, Unicode expansion/contraction and ASCII-fold edge cases.
- [x] Behavior for terms at and below the limit is consistent and documented.
- [x] Docs, showcase pages, MCP manifests (rebuilt) and skill files are updated if behavior or usage changes.
