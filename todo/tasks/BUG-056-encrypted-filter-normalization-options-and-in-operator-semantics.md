# [BUG-056] Encrypted Filter Semantics: Scalar `in` Operator Divergence, Turkish Dotted `İ` Normalization, and Unwired `INormalizeOptions`

- **Status**: `[ ] OPEN`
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

### Issue B: Default `normalizeFilterValue` Fails Turkish Dotted Capital `İ` (`U+0130`) Equivalence (`'İstanbul' !== 'istanbul'`)
In `normalization.ts:67-85`:
```ts
let str = String(value).normalize('NFKC').trim()
if (options?.asciiFold) { return foldAscii(str) }
if (options?.locale) { str = str.toLocaleLowerCase(options.locale) }
else { str = str.toLowerCase() }
return str
```
- In standard ECMAScript, `'İstanbul'.toLowerCase()` (without `locale: 'tr'`) decomposes capital dotted `İ` (`U+0130`) into `'i\u0307'` (lowercase `'i'` followed by `U+0307` COMBINING DOT ABOVE), producing `'i\u0307stanbul'` (9 code units), whereas `'istanbul'.toLowerCase()` produces `'istanbul'` (8 code units).
- Because `U+0307` after `'i'` is not stripped by default, `normalizeFilterValue('İstanbul') === normalizeFilterValue('istanbul')` evaluates to **`false`** unless the caller explicitly configures `locale: 'tr'` or `asciiFold: true`!

### Issue C: `INormalizeOptions` (`locale`, `asciiFold`) Is Not Exposed on `IProviderEncryptionOptions` or Forwarded by DataProviders
- `IProviderEncryptionOptions` (`types/context.ts`) does not include `locale?: string` or `asciiFold?: boolean`.
- `AEncryptedClientProvider.ts:129` instantiates `new CSearchIndex(enc.hmacKey, fields, enc.minSearchLength, rangeBuckets)` without passing the 5th argument (`options?: INormalizeOptions`).
- `CTreeClientDataProvider.ts:638, 745` and `CSearchIndex.ts:602, 612` (`verifyDecryptedRows` / `verifyDecryptedRow`) call `evaluateFilter(norm, row)` without passing `this.options` (`INormalizeOptions`)!

---

## 2. Proposed Solution

1. **Strip Stray `U+0307` Combining Dot Above After `'i'` in `normalizeFilterValue` & Wire `INormalizeOptions` Through Providers**:
   - In `normalization.ts`, after `.toLowerCase()`, strip `\u0307` (combining dot above produced by `İ.toLowerCase()`) so `'İstanbul'` and `'istanbul'` normalize identically by default even when `locale` is not explicitly specified.
   - Add `locale?: string` and `asciiFold?: boolean` to `IProviderEncryptionOptions` (`types/context.ts`), forward them when constructing `CSearchIndex` in `AEncryptedClientProvider.ts:129`, and pass `this.options` to `evaluateFilter` in `CSearchIndex.verifyDecryptedRows` (`L602`), `CSearchIndex.verifyDecryptedRow` (`L612`), `CFlatClientDataProvider`, and `CTreeClientDataProvider`.
2. **Unify `in` / `notIn` Operator Handling Across `CSearchIndex` and `rewriteEncryptedFilters`**:
   - In `CSearchIndex.ts:969-994` (`isWhitelistEmpty` branch), handle scalar string `In` / `NotIn` via trigram substring matching identically to `L775-890`.
   - In `rewriteEncryptedFilters.ts`, if `op` is `In` or `NotIn` and `rawValue` is a scalar string (not an `Array` or `Set`), route to `trigramFields` when configured on that field, or require an `Array`/`Set` for blind-index set membership.

---

## 3. Acceptance Criteria

- [ ] `normalizeFilterValue('İstanbul') === normalizeFilterValue('istanbul')` is `true` by default, and `normalizeFilterValue('ISPARTA', { locale: 'tr' }) === normalizeFilterValue('ısparta', { locale: 'tr' })` and `normalizeFilterValue('Çelik', { asciiFold: true }) === normalizeFilterValue('Celik', { asciiFold: true })` are `true`.
- [ ] `IProviderEncryptionOptions` accepts `locale` and `asciiFold` and forwards them to `CSearchIndex`, `verifyDecryptedRows`, `CFlatClientDataProvider`, and `CTreeClientDataProvider`.
- [ ] `CSearchIndex` handles scalar string `In` / `NotIn` identically whether `indexedFields` whitelist is empty or populated.
- [ ] Unit tests verify Turkish case/diacritic normalization across `CSearchIndex`, `filterLogic`, `CFlatClientDataProvider`, and `rewriteEncryptedFilters`.

