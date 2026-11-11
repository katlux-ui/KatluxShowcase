# BUG-068: Cryptographic Core Engine: Strict Mode Raw/CryptoKey Rejections, `_warmedKey` Options Mutation, and Runtime Plaintext Detection Divergence

| Metadata | Details |
| :--- | :--- |
| **Status** | `Closed` |
| **Priority** | `P0` (Critical Security Architecture & Key Rotation Defect) |
| **Package** | `@katlux/providers` |
| **Subsystem** | Encryption Providers (`AEncryptionProvider`, `CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider`, `encryptionFactory`, `RequestProvider`) |
| **Affected Files** | `packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts`<br>`packages/katlux-providers/services/EncryptionProvider/CWebCryptoEncryptionProvider.ts`<br>`packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.ts`<br>`packages/katlux-providers/services/EncryptionProvider/encryptionFactory.ts`<br>`packages/katlux-providers/services/RequestProvider/RequestProvider.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External security audit of `@katlux/providers` cryptographic core engine identified multiple critical vulnerabilities affecting key lifecycle, strict envelope enforcement, and cross-runtime consistency:

1. **Strict Mode Rejects High-Entropy Raw Keys and `CryptoKey` Instances (`AEncryptionProvider.ts:518-523`)**:
   - In `AEncryptionProvider.ts`:
     ```typescript
     if (options?.strict && !options?.allowInsecureKdf && !this.allowInsecureKdf) {
         const kdf = payload.kdf ? String(payload.kdf).toLowerCase() : undefined
         if (!kdf || kdf === 'none') {
             return new Error(`[AEncryptionProvider] ERR_INSECURE_KDF: Envelope with kdf: "none" (or missing kdf) is rejected under strict mode. Set allowInsecureKdf: true to permit insecure raw SHA-256 KDF.`)
         }
     }
     ```
   - When encrypting with a raw 256-bit AES key or pre-derived `CryptoKey`, no KDF is needed (or used). The envelope has `payload.kdf === undefined`.
   - Under `strict: true`, every valid, high-entropy raw key or `CryptoKey` envelope is rejected as `ERR_INSECURE_KDF`.
   - Furthermore, `allowInsecureKdf` is not forwarded by `createEncryptionProvider` (`encryptionFactory.ts:37-47`) or by `buildEncryptionContext` (`RequestProvider.ts:808-839`).
   - If `allowInsecureKdf: true` is enabled, it inadvertently re-allows insecure unsalted SHA-256 passphrase envelopes under strict mode.
2. **`_warmedKey` Pinning Mutates Caller's Options Object (`CWebCryptoEncryptionProvider.ts:114-116, 373-375`)**:
   - In `CWebCryptoEncryptionProvider.ts`:
     ```typescript
     // Line 373-375:
     if (options) {
         options._warmedKey = res
     }
     // Line 114-116:
     if (options?._warmedKey) {
         return options._warmedKey
     }
     ```
   - `_warmedKey` mutates the caller's `options` argument in place.
   - If an application reuses an `options` object across encryptions and changes `options.key`, `options._warmedKey` remains pinned to the previous key.
   - Subsequent ciphertexts are encrypted with the old passphrase/key, completely breaking key rotation and leaking data under revoked keys.
3. **Strict Plaintext Injection Detection Fails Outside `fields` Mode & Diverges Between Node and WebCrypto (`RequestProvider.ts:883`, `AEncryptionProvider.ts:996-1002`, `CNodeCryptoEncryptionProvider.ts:1004-1006`)**:
   - In `AEncryptionProvider.ts:996-998`:
     ```typescript
     const strictViolationKeys = (options?.strict === true && options?.fields && options.fields.length > 0)
         ? targetKeys.filter(key => payload[key] !== undefined && payload[key] !== null && !this.isEncrypted(payload[key]))
         : []
     ```
     If `options.fields` is not explicitly set, `strictViolationKeys` is empty. A response containing unencrypted fields (e.g. `{ balance: 999999 }`) is accepted as authentic!
   - In contrast, in `CNodeCryptoEncryptionProvider.ts:1004`:
     ```typescript
     const strictViolationKeys = options?.strict
         ? targetKeys.filter(k => result[k] !== undefined && result[k] !== null && !this.isEncrypted(result[k]))
         : []
     ```
     Node rejects unencrypted keys even when `options.fields` is absent (flagging `id` as unencrypted plaintext), creating divergent behavior between browser and server environments.

---

## 2. Root Cause Analysis

### 2.1. Strict KDF Check Does Not Distinguish Passphrases From Raw Keys
An envelope generated from a raw 256-bit key or `CryptoKey` does not require PBKDF2/Argon2. The check conflates "missing KDF on raw key" with "insecure unsalted SHA-256 passphrase KDF".

### 2.2. Mutable Cache Poisoning on Caller Context
`options` should be treated as read-only. Assigning internal caching artifacts like `options._warmedKey` leaks mutable state across independent encryption calls.

### 2.3. Divergent Strict Violation Guard Logic
`AEncryptionProvider.ts` checks `options?.fields && options.fields.length > 0`, while `CNodeCryptoEncryptionProvider.ts` only checks `options?.strict`. Neither correctly handles envelope-level payloads or distinguished plaintext identifier keys (such as `id`, `_id`).

---

## 3. Implementation Requirements

1. **Distinguish Raw Keys / CryptoKeys from Insecure KDF in Strict Mode (`AEncryptionProvider.ts`)**:
   - Allow envelopes without KDF when the active key is a raw 256-bit AES key or `CryptoKey`.
   - Explicitly reject `kdf: "none"` or unsalted SHA-256 passphrases under strict mode, without requiring `allowInsecureKdf: true` for legitimate raw keys.
   - Forward `allowInsecureKdf` and `strict` in `encryptionFactory.ts` and `RequestProvider.ts:808-839`.
2. **Eliminate Caller Object Mutation for `_warmedKey` (`CWebCryptoEncryptionProvider.ts`)**:
   - Remove `options._warmedKey = res`.
   - Store warmed key caches solely in provider-owned internal WeakMap or Map structures keyed by immutable key references, not by mutating user-supplied options objects.
3. **Harmonize Strict Mode Plaintext Injection Detection Across Node & WebCrypto**:
   - Standardize `strictViolationKeys` logic between `AEncryptionProvider.ts` and `CNodeCryptoEncryptionProvider.ts`.
   - When `options.fields` is specified, verify all specified fields are encrypted.
   - Provide explicit whitelist options (e.g. `unencryptedFields: ['id']`) to avoid rejecting expected record identifiers while strictly rejecting unexpected plaintext data fields.

---

## 4. Verification & Testing Criteria

- [x] Unit test: Encrypt and decrypt a payload using a raw 256-bit `CryptoKey` with `strict: true`. Must succeed without `ERR_INSECURE_KDF`.
- [x] Unit test: Reuse options object `{ strict: true, key: 'key1' }`, warm key, change `options.key = 'key2'`. Verify subsequent encryption uses `key2`.
- [x] Cross-runtime test: Verify WebCrypto and Node providers exhibit identical behavior when validating unencrypted fields under `strict: true`.
- [x] Run full test suite: `npm run ai:test`.

