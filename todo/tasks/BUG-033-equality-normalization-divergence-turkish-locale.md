# [BUG-033] Equality Normalization Divergence Between Plain and Encrypted Paths (Turkish Locale)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Major / Correctness)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers`, `@katlux/toolkit` / `CSearchIndex.ts`, `filterLogic.ts`, `rewriteEncryptedFilters.ts`
- **Related Files**: `packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts:12, 206-216`, `packages/katlux-toolkit/src/runtime/composables/filterLogic.ts:4-13, 99-100`, `packages/katlux-providers/services/EncryptionProvider/rewriteEncryptedFilters.ts:255-258`
- **Assignee**: Unassigned

---

## Description

Character normalization diverges between the encrypted blind-index pathway and the unencrypted/in-memory filtering pathway:

1. **Unicode NFKC vs Vanilla `toLowerCase`**:
   - `CSearchIndex` and `CKeyManager.computeBlindIndex` apply Unicode normalization:
     `String(val).normalize('NFKC').trim().toLowerCase()`
   - Standard filtering in `filterLogic.ts` uses vanilla `toLowerCase()` without Unicode normalization or trimming.
   - For non-ASCII characters and special locales (such as Turkish dotted/dotless `I`/`ı` and `İ`/`i`):
     - `İstanbul !== istanbul`
     - `ISPARTA !== ısparta`
     - `Çelik !== Celik`
   - A search that matches in-memory against unencrypted data fails against blind-indexed encrypted data, and vice versa.

2. **Semantic Discrepancy for `in` Operator**:
   - In `filterLogic.ts`, the `in` operator is implemented as a substring match (`haystack.includes(needle)`).
   - In `rewriteEncryptedFilters.ts` and `ADataProvider`, the `in` operator represents set membership (`val IN (list)`).

---

## Acceptance Criteria

1. **Shared Normalization Primitive**:
   - Create a single, shared normalization utility used across `@katlux/toolkit` (`filterLogic.ts`) and `@katlux/providers` (`CSearchIndex.ts`, `rewriteEncryptedFilters.ts`, `CKeyManager.ts`).
   - Support proper locale handling or document deterministic ASCII/Unicode NFKC folding rules.
2. **Align Operator Semantics**:
   - Standardize `in` as set membership (`val IN [a, b, c]`).
   - Reserve substring searching exclusively for `contains` / `like`.
3. **Automated Unit Tests**:
   - Add tests verifying identical normalization results across `filterLogic.ts` and `CSearchIndex.ts` for unicode strings and special characters.
