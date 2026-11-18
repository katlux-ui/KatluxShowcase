# [BUG-098] Key Management, Migration & Pinning Hardening: Unbounded Raw-Key Maps, Default Forged targetKid Verification, Extractability & TOFU Pinning Flow Wiring

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`, `packages/katlux-providers/services/RequestProvider/**`)
- **Type**: `Bugfix / Security`
- **Related Tasks**: TASK-079
- **Assignee**: Unassigned

---

## 1. Objective

Re-evaluation of the minor cryptographic findings (m3, m4, m5, m7, m8, m9) confirmed that several remain unresolved or only partially addressed in the current codebase:

1. **m3 — Raw Key Material Used as Key of Module-Level Unbounded `Map`s**:
   - In `packages/katlux-providers/services/EncryptionProvider/keyManager/keySignatures.ts:13, 235`, `export const _bidxHmacKeyCache = new Map<string, CryptoKey>()` is an unbounded module-level `Map` that uses `const cacheKey = \`\${resolvedKey}:\${targetIterations}\`` — storing the raw plaintext HMAC passphrase directly as a heap Map key.
   - In `packages/katlux-providers/services/RequestProvider/requestHelpers/requestIdentityHelpers.ts:41, 70-85`, `const ephemeralKeyDiscriminators = new Map<string, string>()` is an unbounded module-level `Map` that uses `keyLookup = rawKey` (raw passphrase) or `Array.from(rawKey).join(',')` (raw binary key bytes) directly as a heap Map key.

2. **m4 — Default 310k PBKDF2 Iterations Below Current OWASP 600k Recommendation & Hardcoded in Stream Cipher**:
   - While `DEFAULT_MAX_ALLOWED_ITERATIONS` was raised from `350_000` to `1_000_000` (`cryptoUtils.ts:273`), the default PBKDF2-HMAC-SHA256 iteration count across `CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider`, `CWebCryptoAESCBCProvider`, `CKeyManager`, and `reencryptBatch` remains `310_000` instead of OWASP's current `600_000` recommendation.
   - `CWebCryptoStreamCipher.ts:106` still hardcodes `iterations: 310_000` with no configuration option, and `CKeyManager.deriveKey`, `deriveAuthAndEncryptionKeys`, and `deriveBlindIndexHmacKey` do not enforce `maxAllowedIterations`.

3. **m5 — Migration (`reencryptDataset` / `reencryptBatch`) Skips Forged `kid === targetKid` Rows and Returns `success: true` in Default Mode**:
   - In `processRowFieldReencryption` (`reencryptField.ts:192-196`):
     ```ts
     if (envelope.kid === options.targetKid && !options.force) {
         if (!options.strict) {
             skippedFields.push(field)
             return
         }
     ```
     Because `options.strict` is `undefined` (`false`) by default, any row with a forged `kid === targetKid` is skipped without verifying authenticity under `targetKey`, and `reencryptDataset` returns `success: true`. Even under `strict: true`, lines 231-249 silently re-encrypt forged `kid === targetKid` envelopes if an older key in `keyring` decrypts them instead of flagging the forged `kid` unless recovery is explicitly requested.

4. **m7 — Remaining Default `extractable: true` Key Generation Helpers**:
   - While `CKeyManager.generateAESKey`, `generateRSAKeyPair`, and `generateECDHKeyPair` now default to `extractable = false`, `CRSAEncryptionProvider.generateKeyPair` (`CRSAEncryptionProvider.ts:116-118`) and `CECDHEncryptionProvider.generateKeyPair` (`CECDHEncryptionProvider.ts:134-136`) hardcode `extractable = true` without an override parameter, and `CKeyManager.generateSigningKeyPair` / `generateECDSAKeyPair` (`keySignatures.ts:27, 50`) still default to `extractable: boolean = true`.

5. **m8 & m9 — Key Pinning (`CKeyPinningStore` / `verifyAndPinKey`) Still Not Wired Into Any Flow & Optional Asymmetric Sender Verification**:
   - `CKeyPinningStore` (`CMemoryKeyPinningStore`, `CLocalStorageKeyPinningStore`, `CIndexedDBKeyPinningStore`) and `CKeyManager.verifyAndPinKey` are completely unwired standalone utilities and are not integrated into `CRSAEncryptionProvider`, `CECDHEncryptionProvider`, `IEncryptionContext`, `IProviderEncryptionOptions`, `RequestProvider`, or `DataProvider`.

---

## 2. Scope & Requirements

- 1. Hash key material before indexing into `_bidxHmacKeyCache` (`keySignatures.ts`) and `ephemeralKeyDiscriminators` (`requestIdentityHelpers.ts`), and add bounded LRU eviction (e.g. max 100 entries) to both module-level maps and provider `_keyringCache` maps.
- 2. Centralize `DEFAULT_PBKDF2_ITERATIONS = 600_000`, expose `kdfIterations` in `IStreamEncryptionOptions`/`IStreamDecryptionOptions` (`CWebCryptoStreamCipher.ts`), and enforce `maxAllowedIterations` ceiling in `CKeyManager` KDF methods.
- 3. Always verify `envelope.kid === options.targetKid` envelopes against `targetKey` by default in `reencryptField.ts` (unless explicitly disabled via `verifyTargetKid: false`), and report forged `kid === targetKid` envelopes as `ERR_REKEY_INTEGRITY_FAILED` unless an explicit `recoverForgedTargetKid: true` option is set.
- 4. Default `extractable: boolean = false` in `CRSAEncryptionProvider.generateKeyPair`, `CECDHEncryptionProvider.generateKeyPair`, `CKeyManager.generateSigningKeyPair`, and `CKeyManager.generateECDSAKeyPair`.
- 5. Wire `pinningStore` / `verifyAndPinKey` and optional sender signature verification into `IEncryptionContext`, `IProviderEncryptionOptions`, `CRSAEncryptionProvider`, `CECDHEncryptionProvider`, `RequestProvider`, and `DataProvider`.

---

## 3. Acceptance Criteria

- [ ] Replace raw key material in module-level Map keys in `_bidxHmacKeyCache` (`keySignatures.ts:13, 235`) and `ephemeralKeyDiscriminators` (`requestIdentityHelpers.ts:41, 70-85`) with hashed identifiers (`getSafeKeyIdentifier` / SHA-256 digest) and enforce bounded LRU eviction on both caches and provider `_keyringCache` maps.
- [ ] Export a shared `DEFAULT_PBKDF2_ITERATIONS = 600_000` constant aligned with current OWASP PBKDF2-HMAC-SHA256 recommendations (while preserving configurable `kdfIterations` for 100k edge runtimes), make `kdfIterations` configurable in `CWebCryptoStreamCipher`, and enforce `maxAllowedIterations` in `CKeyManager.deriveKey`, `deriveAuthAndEncryptionKeys`, and `deriveBlindIndexHmacKey`.
- [ ] In `reencryptBatch` / `reencryptDataset` (`reencryptField.ts:192-259`), always verify envelopes where `envelope.kid === options.targetKid` against `targetKey` by default (even when `options.strict` is not set), and fail with `ERR_REKEY_INTEGRITY_FAILED` when `targetKey` authentication fails on a forged `kid === targetKid` envelope instead of silently skipping the row and returning `success: true`.
- [ ] Change default `extractable` parameter to `false` on `CRSAEncryptionProvider.generateKeyPair`, `CECDHEncryptionProvider.generateKeyPair`, `CKeyManager.generateSigningKeyPair`, and `CKeyManager.generateECDSAKeyPair`.
- [ ] Wire `CKeyPinningStore` and `CKeyManager.verifyAndPinKey` into `IEncryptionContext` / `IProviderEncryptionOptions` (`pinningStore`, `pinEntityId`, `pinningOptions`) and execute key pinning verification in `CRSAEncryptionProvider` and `CECDHEncryptionProvider` (and through `RequestProvider` / `DataProvider` context builders), plus support optional sender signature verification for RSA/ECDH envelopes.
