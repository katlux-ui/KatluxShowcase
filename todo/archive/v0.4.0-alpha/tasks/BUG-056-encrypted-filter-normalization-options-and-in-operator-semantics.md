# [BUG-056] Encrypted Filter Semantics: Scalar `in` Operator Divergence, Multi-Alphabet Unicode Normalization, and Unwired `INormalizeOptions`

- **Status**: `[x] CLOSED`
- **Priority**: `P1`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`normalization`, `filterLogic`, `CSearchIndex`, `rewriteEncryptedFilters`, `AEncryptedClientProvider`, `CTreeClientDataProvider`)
- **Related Files**:
  - `packages/katlux-providers/services/utils/normalization.ts`
  - `packages/katlux-providers/services/utils/filterLogic.ts`
  - `packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts`
  - `packages/katlux-providers/services/EncryptionProvider/rewriteEncryptedFilters.ts`
  - `packages/katlux-providers/services/DataProvider/AEncryptedClientProvider.ts`
  - `packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts`
  - `packages/katlux-providers/services/EncryptionProvider/types/context.ts`

---

## 1. Problem Statement & Root Cause

Although `normalizeFilterValue` and `foldAscii` were extracted into `packages/katlux-providers/services/utils/normalization.ts`, three semantic divergences remain between plaintext filtering, client-side encrypted search (`CSearchIndex`), and server-side filter rewriting (`rewriteEncryptedFilters`):

### Issue A: Scalar String `in` / `notIn` Operator Has Contradictory Semantics Across `filterLogic`, `CSearchIndex`, and `rewriteEncryptedFilters`
1. **Plaintext `filterLogic.ts` (`L93-95`)**: When `operator === EDataFilterOperator.In` and `typeof filterValue === 'string'`, `compareIn` delegates to `compareContains(rowValue, filterValue, options)` (**substring match**).
2. **`CSearchIndex.ts` when `indexedFields` whitelist is non-empty (`L394-456` and `L775-823`)**: When `filterValue` is not an `Array` or `Set`, `In` and `NotIn` execute **trigram substring matching**.
3. **`CSearchIndex.ts` when `indexedFields` whitelist is empty (`L969-994`)**: In the `else if (isWhitelistEmpty && isBlindIndexOp)` branch right below in the same file:
   ```ts
   const values = Array.isArray(filterValue) ? filterValue : (filterValue instanceof Set ? Array.from(filterValue) : [filterValue])
   const tokens = await Promise.all(values.map(v => this.computeToken(v, key)))
   ```
   A scalar string `filterValue` is wrapped into `[filterValue]` and compared via **exact equality blind-index token** (`entry.token`) instead of trigram substring matching!
4. **`rewriteEncryptedFilters.ts` (`L403-457`)**: When `operator === EDataFilterOperator.In` or `NotIn` is passed a scalar string `filterValue` on a field configured in `trigramFields` or `blindIndexFields`, it wraps `[rawValue]` and computes **exact equality blind-index tokens** (`email_bidx = $1`), rather than rewriting scalar string `in` to trigram search (or requiring an array for set-membership `in`).

### Issue B: Multi-Alphabet Case-Folding Quirks, Non-Decomposable Extended Latin Characters, and Non-Latin Script Corruption in `normalization.ts`
In `normalization.ts:32-85`:
1. **Default Case-Folding Quirks (`asciiFold: false`)**:
   - **Turkic Dotted Capital `İ` (`U+0130`)**: In standard ECMAScript, `'İstanbul'.toLowerCase()` (without `locale: 'tr'`) decomposes `İ` (`U+0130`) into `'i\u0307'` (lowercase `'i'` followed by `U+0307` COMBINING DOT ABOVE), so `normalizeFilterValue('İstanbul') === normalizeFilterValue('istanbul')` evaluates to `false`.
   - **Greek Final Sigma (`Σ` `U+03A3` → `ς` `U+03C2` vs `σ` `U+03C3`)**: Word-final `Σ` lowercases to `ς` (`U+03C2`) whereas medial `Σ` lowercases to `σ` (`U+03C3`), causing prefix/substring/trigram searches such as `'ΟΔΥΣ'` (`'οδυς'`) to fail against `'ΟΔΥΣΣΕΑΣ'` (`'οδυσσεας'`).
2. **Incomplete Extended Latin Folding in `foldAscii` (`asciiFold: true`)**:
   - `foldAscii` currently hardcodes only Turkish characters before calling `.normalize('NFD').replace(/[\u0300-\u036f]/g, '')`.
   - Letters with strokes, bars, hooks, or ligatures across European/Extended Latin alphabets **do not decompose in Unicode `NFD`** and remain unfolded:
     - **Polish**: `Ł` / `ł` (`U+0141` / `U+0142` → `l`)
     - **German**: `ß` (`U+00DF`), `ẞ` (`U+1E9E` → `ss`)
     - **Nordic (Danish, Norwegian, Icelandic, Faroese)**: `Ø` / `ø` (`o`), `Æ` / `æ` (`ae`), `Ð` / `ð` (`d`), `Þ` / `þ` (`th`)
     - **Croatian / Serbian / Vietnamese / Maltese**: `Đ` / `đ` (`d`), `Ħ` / `ħ` (`h`)
     - **French / Latin Ligatures**: `Œ` / `œ` (`oe`)
     - **Azerbaijani / Turkic**: `ı` (`i`), `Ə` / `ə` (`e`)
3. **Cyrillic & Non-Latin Script Corruption under Unscoped `NFD` Stripping**:
   - Unscoped `.normalize('NFD').replace(/[\u0300-\u036f]/g, '')` corrupts Cyrillic `й` (`U+0439`, which decomposes to `и + \u0306` in `NFD`) into `и` (`U+0438`), even though `й` and `и` are distinct letters in Cyrillic alphabets.
4. **No Custom Normalizer Escape Hatch**:
   - `INormalizeOptions` lacks a custom `normalizer?: (value: string) => string` callback for domain- or script-specific normalization rules (e.g. Arabic/Persian Alef/Yeh/Kaf unification and Tashkeel stripping, Hebrew Sofit/Niqqud folding, or custom transliteration).

### Issue C: `INormalizeOptions` (`locale`, `asciiFold`, `normalizer`) Is Not Exposed on `IProviderEncryptionOptions` or Forwarded by DataProviders
- `IProviderEncryptionOptions` (`types/context.ts`) does not include `locale?: string`, `asciiFold?: boolean`, or `normalizer?: (value: string) => string`.
- `AEncryptedClientProvider.ts:129` instantiates `new CSearchIndex(enc.hmacKey, fields, enc.minSearchLength, rangeBuckets)` without passing the 5th argument (`options?: INormalizeOptions`).
- `CTreeClientDataProvider.ts:638, 745` and `CSearchIndex.ts:602, 612` (`verifyDecryptedRows` / `verifyDecryptedRow`) call `evaluateFilter(norm, row)` without passing `this.options` (`INormalizeOptions`)!

---

## 2. Proposed Solution

1. **Multi-Alphabet Normalization (`normalizeFilterValue` & `foldAscii`) + Pluggable `normalizer` Hook**:
   - **Default Mode (`normalizeFilterValue`)**:
     - Strip stray `\u0307` (combining dot above produced by `İ.toLowerCase()`) so `'İstanbul'` and `'istanbul'` normalize identically by default even when `locale` is not specified.
     - Fold Greek final sigma `ς` (`\u03C2`) to medial sigma `σ` (`\u03C3`) so Greek substring, trigram, and equality queries match consistently regardless of word boundaries.
   - **ASCII Folding Mode (`foldAscii`)**:
     - Replace the Turkish-only `.replace()` chain with a unified Extended Latin pre-compiled map covering all non-decomposable Latin letters (`İ/ı -> i`, `Ł/ł -> l`, `Ø/ø -> o`, `Đ/đ -> d`, `Ħ/ħ -> h`, `Ð/ð -> d`, `Þ/þ -> th`, `ß/ẞ -> ss`, `Æ/æ -> ae`, `Œ/œ -> oe`, `Ə/ə -> e`).
     - Preserve distinct non-Latin base letters (such as Cyrillic `Й`/`й` `U+0419`/`U+0439`) during `NFD` diacritic stripping so non-Latin words are not corrupted when `asciiFold: true` is enabled on mixed-script datasets.
   - **Pluggable Custom Hook (`INormalizeOptions.normalizer`)**:
     - Add `normalizer?: (value: string) => string` to `INormalizeOptions` so applications can inject custom script normalizers (e.g., Arabic/Persian, Hebrew, CJK, or custom transliteration) applied uniformly across `filterLogic`, `CSearchIndex`, `CKeyManager`, and `rewriteEncryptedFilters`.
   - **Wire `INormalizeOptions` Through Providers**:
     - Add `locale?: string`, `asciiFold?: boolean`, and `normalizer?: (value: string) => string` to `IProviderEncryptionOptions` (`types/context.ts`), forward them when constructing `CSearchIndex` in `AEncryptedClientProvider.ts:129`, and pass `this.options` to `evaluateFilter` in `CSearchIndex.verifyDecryptedRows` (`L602`), `CSearchIndex.verifyDecryptedRow` (`L612`), `CFlatClientDataProvider`, and `CTreeClientDataProvider`.
2. **Unify `in` / `notIn` Operator Handling Across `CSearchIndex` and `rewriteEncryptedFilters`**:
   - In `CSearchIndex.ts:969-994` (`isWhitelistEmpty` branch), handle scalar string `In` / `NotIn` via trigram substring matching identically to `L775-890`.
   - In `rewriteEncryptedFilters.ts`, if `op` is `In` or `NotIn` and `rawValue` is a scalar string (not an `Array` or `Set`), route to `trigramFields` when configured on that field, or require an `Array`/`Set` for blind-index set membership.

---

## 3. Acceptance Criteria

- [x] Default `normalizeFilterValue` normalizes Turkish `'İstanbul'` === `'istanbul'` and Greek `'ΟΔΥΣ'` === `'οδυσ'` (`ς` → `σ`), while `{ locale: 'tr' }` normalizes `'ISPARTA'` === `'ısparta'`.
- [x] `foldAscii` (`{ asciiFold: true }`) folds Extended Latin non-decomposable characters across languages (`'Çelik'` === `'Celik'`, Polish `'Łódź'` === `'lodz'`, German `'Straße'` / `'STRASSE'` === `'strasse'`, Nordic `'Øresund'` === `'oresund'`, `'Ærø'` === `'aero'`, Croatian/Vietnamese `'Đà Nẵng'` === `'da nang'`, French `'Cœur'` === `'coeur'`, Azerbaijani `'Əli'` === `'eli'`) without corrupting Cyrillic `'Йошкар-Ола'` (`'й'` preserved).
- [x] `INormalizeOptions` supports an optional `normalizer?: (value: string) => string` callback and `IProviderEncryptionOptions` forwards `locale`, `asciiFold`, and `normalizer` to `CSearchIndex`, `verifyDecryptedRows`, `CFlatClientDataProvider`, and `CTreeClientDataProvider`.
- [x] `CSearchIndex` handles scalar string `In` / `NotIn` identically whether `indexedFields` whitelist is empty or populated, and `rewriteEncryptedFilters` routes scalar string `In` / `NotIn` to trigram matching when configured.
- [x] Unit tests verify multi-alphabet case/diacritic normalization and custom `normalizer` hooks across `normalization`, `CSearchIndex`, `filterLogic`, `CFlatClientDataProvider`, and `rewriteEncryptedFilters`.

