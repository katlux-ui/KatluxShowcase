# [BUG-054] Searchable Encryption: Blind Index Passphrase KDF Hardening, Key Isolation Guard, and `CSearchIndex` Domain Separation Bugs

- **Status**: `[x] CLOSED`
- **Priority**: `P1`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`CKeyManager`, `CSearchIndex`, `AEncryptedClientProvider`, `AEncryptionProvider`)
- **Related Files**:
  - `packages/katlux-providers/services/EncryptionProvider/CKeyManager.ts`
  - `packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts`
  - `packages/katlux-providers/services/DataProvider/AEncryptedClientProvider.ts`
  - `packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts`

---

## 1. Problem Statement & Root Cause

Three cryptographic and domain-separation defects remain in the blind indexing and `CSearchIndex` implementation:

### Issue A: `CKeyManager.deriveBlindIndexHmacKey` Uses Single-Round HKDF for String Passphrases and Lacks Key-Reuse Guard (`hmacKey === key`)
In `CKeyManager.ts:1217-1242`:
- When a string passphrase is supplied to `deriveBlindIndexHmacKey`, it imports the UTF-8 bytes as raw HKDF input key material and runs a single-round `HKDF-SHA256` with a static salt (`'katlux-blind-index-salt-v1'`) and info (`'katlux-blind-index'`).
- Unlike PBKDF2, HKDF has **zero computational work factor** (single SHA-256 round, ~10⁹ guesses/sec on GPU). If a developer passes a human passphrase string as `hmacKey` (or passes the exact same passphrase/key reference to both `encryption.key` and `encryption.hmacKey`, which `AEncryptedClientProvider.ts:122` and `AEncryptionProvider.ts:159` do not check), an attacker who obtains one `_bidx` token and a known plaintext value can brute-force the passphrase at raw SHA-256 speed and compromise the AES data key.

### Issue B: `CSearchIndex.evaluateField` Omits `field` Argument When Computing Trigram Tokens for `NotIn`, `contains`, and `like`
In `CSearchIndex.ts`:
- `indexRow` (`L255`) indexes trigram tokens with field domain separation: `await this.computeTrigramTokens(rawVal, field)` (which signs `"${field}:tri:${trigram}"`).
- However, in `CSearchIndex.evaluateField`:
  - At `L487` (`NotIn` scalar substring check): `const queryTrigramTokens = await this.computeTrigramTokens(filterValue)` — **`field` is omitted!**
  - At `L519` (`contains` / `like` check): `const queryTrigramTokens = await this.computeTrigramTokens(filterValue)` — **`field` is omitted!**
- Because `field` is omitted, `computeTrigramTokens(filterValue)` signs `":tri:${trigram}"` (empty field name), which **never matches** the field-scoped tokens (`"${field}:tri:${trigram}"`) stored in `entry.trigrams`! Calling `searchIndex.evaluateField('contains', row, 'name', 'ali')` always returns `false`, and calling `searchIndex.evaluateField('nin', row, 'name', 'ali')` always returns `true`!

### Issue C: `CSearchIndex` Unscoped `legacyToken` / `legacyTrigrams` Queries and Unscoped `CKeyManager.computeBlindIndex` Calls
- In `CKeyManager.computeBlindIndex` (`CKeyManager.ts:1285-1290`), if `options?.field === undefined && options?.type === undefined`, `inputToSign` is just `normalized` without any type prefix (`eq:` vs `tri:`), meaning a 3-character equality token computed without options is identical to a trigram token computed without options.
- In `CSearchIndex._compileEvaluator` (`L756, L766, L792, L828, L859, L912, L949, L960, L972, L985, L1015`), every query computes both `computeToken(val, key)` and an unscoped `legacyToken = computeToken(val)` (which uses `type: 'eq'` and `field: undefined`). If precomputed tokens on a row were generated without field scoping, cross-field token collisions (`billing_city` vs `shipping_city`) and equality-vs-trigram collisions on 3-character values remain possible unless legacy unscoped fallback is opt-in.

---

## 2. Proposed Solution

1. **Reject `hmacKey === key` & Harden Passphrase Derivation in `deriveBlindIndexHmacKey`**:
   - In `AEncryptedClientProvider.initEncryption` (`L122`) and `AEncryptionProvider.computeBlindIndex` (`L159`), throw `ERR_BIDX_KEY_REUSE_FORBIDDEN` if `enc.hmacKey === enc.key` (when `enc.key` is defined).
   - In `CKeyManager.deriveBlindIndexHmacKey`, stretch string passphrases using PBKDF2-HMAC-SHA256 (or two-stage PBKDF2 -> HKDF with domain separation `'katlux-blind-index'`) and memoize the derived `CryptoKey` by key identifier so repeated calls do not re-run PBKDF2.
2. **Pass `field` to `computeTrigramTokens` in `CSearchIndex.evaluateField`**:
   - At `CSearchIndex.ts:487` (`NotIn`) and `L519` (`contains` / `like`), pass `field`: `await this.computeTrigramTokens(filterValue, field)`.
3. **Always Prefix Token Type (`eq` vs `tri`) in `CKeyManager.computeBlindIndex` and Make Legacy Unscoped Fallback Opt-In**:
   - Ensure `CKeyManager.computeBlindIndex` always includes the token type prefix (`type: 'eq' | 'tri'`) and optional `kid` when provided, and gate unscoped `legacyToken` / `legacyTrigrams` fallback in `CSearchIndex` behind an explicit option (`allowLegacyUnscopedTokens?: boolean`, defaulting to `false`).

---

## 3. Acceptance Criteria

- [x] Passing identical `key` and `hmacKey` to `AEncryptedClientProvider` or `AEncryptionProvider` throws `ERR_BIDX_KEY_REUSE_FORBIDDEN`.
- [x] `CSearchIndex.evaluateField('contains', row, 'name', 'ali')` and `CSearchIndex.evaluateField(EDataFilterOperator.NotIn, row, 'name', 'ali')` pass `field` to `computeTrigramTokens` and accurately match indexed trigram tokens.
- [x] A 3-character string's equality token (`type: 'eq'`) and trigram token (`type: 'tri'`) never collide, and tokens for two different fields (`billing_city` vs `shipping_city`) never collide.
- [x] Unit tests in `CSearchIndex.spec.ts` cover `evaluateField` with `contains`, `like`, and `NotIn` on domain-separated fields, as well as `ERR_BIDX_KEY_REUSE_FORBIDDEN`.

