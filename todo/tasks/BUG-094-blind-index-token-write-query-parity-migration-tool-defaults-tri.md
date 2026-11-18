# [BUG-094] Blind-Index Token Write↔Query Parity: Migration Tool Defaults, Trigram `kid` Framing, Versioned Tokens & Token Scheme Versioning

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/reencrypt/reencryptField.ts`, `rewriteEncryptedFilters.ts`, `keyManager/keySignatures.ts`, `CSearchIndex.ts`)
- **Type**: `Bugfix`
- **Related Tasks**: TASK-079
- **Assignee**: Unassigned
- **Updated**: 2026-11-18

---

## 1. Objective

Re-evaluation of *'rewriter equality tokens are field-agnostic / cannot query field-scoped tokens written by CSearchIndex and the migration tool'* and *'re-indexing ignores normalization; tokens are unversioned'*. The rewriter side was fixed (it now passes `{ field, type }`), but write↔query parity is still broken in the migration tooling, so searches on migrated data can still return nothing:

- **Equality tokens**: `rewriteEncryptedFilters` always computes `{ field, type: 'eq' }` tokens (rewriteEncryptedFilters.ts L330-334). `reencryptField.updateFieldBlindIndexes` (reencrypt/reencryptField.ts L101-108) only adds `{ field, type: 'eq' }` when `options.blindIndex.domainSeparation` is truthy — **default is unscoped**, and the BUG-067 test (reencryptDataset.trigrams-and-salt.spec.ts L204-223) even asserts the *unscoped* token. Result: tokens written by the migration tool with defaults never match rewriter queries, and `email`/`backup_email` are cross-column linkable again.
- **Trigram tokens**: rewriter passes `kid` into `computeBlindIndex` for trigrams (rewriteEncryptedFilters.ts L243-248 → framed into the HMAC, keySignatures.ts L332-336), whereas `reencryptField` (L124-133), `CSearchIndex.computeTrigramTokens` (CSearchIndex.ts L207-219) and the eq path never pass `kid`. Unless the application adds `kid` itself, trigram tokens queried by the rewriter cannot equal written tokens. No existing test round-trips a written trigram token through the rewriter.
- **Versioned tokens**: the migration tool can emit `v2:<hex>` tokens (`versionTag`) and version columns, but `IEncryptedFilterRewriteOptions` has no `version`/`versionTag`, so the rewriter queries `<hex>` and never matches `v2:<hex>`. Version tags are opt-in, not part of the HMAC input, and do not capture normalization options/scope — a change of locale, asciiFold, normalizer, field scope or framing silently invalidates persisted tokens with no way to detect it.
- HMAC length-prefix framing (DEBT-036) changed every token; there is no documented migration/`allowLegacy` path for previously persisted unframed tokens (`allowLegacyUnscopedTokens` only covers the client `CSearchIndex`).
- Docs do not state the write-side recipe, so integrators cannot reproduce rewriter-compatible tokens.

---

## 2. Scope & Requirements

- Write failing round-trip tests first (write via migration tool / `computeWriteBlindIndex` / `CSearchIndex` → query via `rewriteEncryptedFilters`) for eq, in, contains with single and multi-kid keyrings, `locale: 'tr'`, `asciiFold`, and `versionTag`.
- Make field+type domain separation the default in `reencryptField.updateFieldBlindIndexes`; keep a documented opt-out for legacy unscoped data; update the BUG-067 test expectations.
- Unify `kid` handling: choose one convention (recommended: `kid` is NOT part of the HMAC input because each kid already has its own key) and apply it to the rewriter, `reencryptField`, `CSearchIndex`, `computeMultiBlindIndex` and docs.
- Add `version`/`versionTag` (and token-scheme id covering normalization options + framing version) to `IEncryptedFilterRewriteOptions`; rewriter emits tokens for the configured/previous versions; `reencryptDataset` can select rows by stale token version.
- Document the migration path for legacy unframed / unscoped / unversioned tokens and add a lazy re-index recipe.
- Document the exact write-side token recipe in `encryption-searchable.md` §4–5.

---

## 3. Notes

Re-evaluation 2026-11-18 (items 2 & 6 of the Turkish evaluation). Status: PARTIALLY SOLVED — rewriter is now field-scoped (BUG-066), re-index honors locale/asciiFold/normalizer (BUG-067), HMAC input is length-prefixed, object values use canonicalizeJson. Remaining work is write↔query parity and token versioning. First step must be the failing round-trip tests; the kid mismatch is derived from code reading and must be confirmed empirically before fixing.

---

## 4. Notes

Implemented write<->query parity across reencryptBatch/reencryptDataset, CKeyManager.computeWriteBlindIndex, CSearchIndex, and rewriteEncryptedFilters:
- Defaulted reencryptField eq tokens to `{ field, type: 'eq' }` with explicit `legacyUnscopedTokens` opt-out.
- Unified trigram `kid` framing by omitting `kid` from HMAC input in `rewriteEncryptedFilters` (matching all writers since each `kid` has its own HMAC key).
- Added `version`, `versionTag`, `previousVersions`, `allowLegacyUnscopedTokens`, `normalizerId`, `expectedTokenScheme`, and `computeBlindIndexSchemeId` across rewriter, `outboundFilter`, `reencryptField`, and `CSearchIndex`, plus stale-version/scheme re-indexing in `reencryptBatch`/`reencryptDataset` without churning AES envelopes.
- Documented exact write-side recipe and migration path in `.agents/skills/katlux-providers/providers/encryption-searchable.md`.
- Verified: `@katlux/providers` suite (107 files, 1185 tests) passed; `npm run typecheck:providers` & `npm run build -w @katlux/providers` succeeded; `npm run ai:check` reported only 2 pre-existing errors in `packages/katlux-toolkit`.

---

## 5. Acceptance Criteria

- [x] A round-trip test suite proves that tokens written by every supported writer path (`reencryptBatch`/`reencryptDataset` incl. defaults, `CKeyManager.computeWriteBlindIndex` per the documented recipe, `CSearchIndex`) are found by `rewriteEncryptedFilters` for `==`, `in`, `contains`, across single- and multi-kid keyrings.
- [x] `reencryptBatch` eq tokens are field+type domain-separated by default (opt-out only via an explicit `legacyUnscopedTokens` flag) and match the rewriter output.
- [x] Trigram `kid` framing is identical in rewriter and all writers (either both include `kid` or neither does); decision documented.
- [x] Rewriter can query versioned tokens (`version`/`versionTag`) written by the migration tool; a persisted token scheme/version identifier covers normalization options (`locale`, `asciiFold`, normalizer id), scope and framing so a config change is detectable.
- [x] Documented migration path for tokens persisted before HMAC length-prefix framing, unscoped tokens and unversioned tokens (lazy re-index via `reencryptDataset`).
- [x] `encryption-searchable.md` documents the exact write-side recipe (`{ field, type, kid?, version? }` + normalization) next to the rewriter example.
