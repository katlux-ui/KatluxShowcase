# [BUG-018] Unsupported Operators on Blind Index Fields Leak Plaintext & Must Throw Explicit Error

- **Status**: `[x] COMPLETED`
- **Priority**: `P0 (Critical / Security)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `rewriteEncryptedFilters.ts`
- **Related Files**: `packages/katlux-providers/services/EncryptionProvider/rewriteEncryptedFilters.ts:180-191, 319-326`, `docs/skills/encryption-field-level.md:205-220`
- **Related Task**: `[BUG-019]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-019-sql-rewriter-or-nand-nor-flattening.md)
- **Assignee**: Antigravity

---

## Description

In `rewriteEncryptedFilters`, any operator on a blind-indexed column other than equality (`==`, `in`, `!=`, `nin`) falls back to `{ op: 'raw' }` (`rewriteEncryptedFilters.ts:319-326`).
This fallback passes the raw unencrypted search value through to the rewritten query targeting the blind index column (`email_bidx`).

Because plaintext strings never match hexadecimal HMAC-SHA256 blind index tokens, the query silently returns an empty dataset (`[]`). However, the sensitive plaintext search query (e.g. searching for a confidential SSN, name, or medical code with `>` or `LIKE`) leaks unencrypted to the database, query logs, APM traces, and audit logs.

Additionally, documentation in `encryption-field-level.md` references an outdated configuration signature (`fields: { email: { blindIndex... } }`), whereas the implementation expects `blindIndexFields`. Developers following the documentation inadvertently trigger this fallback path.

---

## Acceptance Criteria

1. **[x] Explicit Operator Rejection**:
   - When a blind-indexed field is queried with an operator unsupported by deterministic blind indexing (e.g. `>`, `<`, `>=`, `<=`, `contains`, `startsWith`, `endsWith`, `regex`), `rewriteEncryptedFilters` MUST immediately throw an `ERR_BIDX_UNSUPPORTED_OPERATOR` error.
   - It must never emit a fallback clause with plaintext values targeting a blind-indexed column.
2. **[x] Schema & API Alignment**:
   - Synchronize documentation in `encryption-field-level.md` to match the active signature of `rewriteEncryptedFilters` (`blindIndexFields: Record<string, IBlindIndexKeyring | IBlindIndexFieldConfig>`).
3. **[x] Automated Unit Tests**:
   - Add negative tests in `packages/katlux-providers/services/EncryptionProvider/multi-kid-blind-index.spec.ts` asserting that operators `>`, `<`, `contains`, and `like` on blind-indexed columns throw `ERR_BIDX_UNSUPPORTED_OPERATOR`.
