# BUG-081: Core Cryptography: Insecure Default Key Extractability (`extractable: true`) & Unchecked `kdf: 'none'` Unsalted Passphrase Encryption

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P0` (Cryptographic Security Vulnerability) |
| **Package** | `@katlux/providers` |
| **Subsystem** | Cryptographic Key Management & Providers (`CKeyManager`, `CWebCryptoEncryptionProvider`) |
| **Affected Files** | `packages/katlux-providers/services/EncryptionProvider/CKeyManager.ts`<br>`packages/katlux-providers/services/EncryptionProvider/keyManager/symmetric.ts`<br>`packages/katlux-providers/services/EncryptionProvider/keyManager/asymmetric.ts`<br>`packages/katlux-providers/services/EncryptionProvider/CWebCryptoEncryptionProvider.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External cryptographic review identified two severe security anti-patterns in the core cryptographic subsystem:

1. **Insecure Default Key Extractability (`extractable: true`) across Key Generation (`CKeyManager.ts:58-76`)**:
   - In `CKeyManager.ts`:
     ```typescript
     static async generateAESKey(length: 128 | 256 = 256, algorithm: 'AES-GCM' | 'AES-CBC' | 'AES-KW' = 'AES-GCM', extractable: boolean = true): Promise<CryptoKey>
     static async generateRSAKeyPair(bits: 2048 | 4096 = 4096, hash: 'SHA-256' | 'SHA-512' = 'SHA-256', extractable: boolean = true): Promise<IKeyPair>
     static async generateECDHKeyPair(curve: 'P-256' | 'P-384' | 'P-521' = 'P-256', extractable: boolean = true): Promise<IKeyPair>
     ```
   - All symmetric keys and private asymmetric keys default to `extractable: true` unless explicitly overridden.
   - In Web Cryptography API threat models, keys should be `extractable: false` by default. When keys are extractable, any malicious third-party script, injected extension, or XSS payload executing in the browser context can call:
     ```javascript
     const rawKey = await window.crypto.subtle.exportKey('raw', key)
     ```
     and exfiltrate the raw cryptographic master key material over the network.
   - Non-extractable keys are held in protected browser memory and can only be used for cryptographic operations (`encrypt`, `decrypt`), preventing direct memory exfiltration.

2. **Unchecked `kdf: 'none'` Unsalted Passphrase Encryption (`CWebCryptoEncryptionProvider.ts:288-320`)**:
   - In `CWebCryptoEncryptionProvider.ts`:
     ```typescript
     // 3. Fallback: SHA-256 digest directly (Backward compatible, zero salt)
     if (kdf === 'none') {
         if (saltOverride) {
             console.warn(
                 '[CWebCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF...'
             )
         }
     }
     ...
     const phraseBytes = textEncoder.encode(passphrase)
     keyHash = await subtle.digest('SHA-256', phraseBytes)
     cryptoKey = await subtle.importKey('raw', keyHash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
     ```
   - When a developer configures `{ kdf: 'none' }` on `CWebCryptoEncryptionProvider`, the provider derives an AES-GCM key using a single, unsalted `SHA-256` digest of the human passphrase (0 salt, 0 work factor iterations).
   - Crucially, when `encrypt()` is invoked, the provider does **not reject** `kdf: 'none'`! It only emits a console warning when `saltOverride` is present during decryption of legacy envelopes.
   - New records can be actively encrypted with cryptographically weak `kdf: 'none'`, completely bypassing modern PBKDF2/HKDF protection and enabling trivial dictionary and rainbow table cracking.

---

## 2. Root Cause Analysis

- **Convenience Over Zero-Trust Defaults**:
  - `generateAESKey` and keypair generators were initialized with `extractable = true` to facilitate easy export and serialization during early development, but this violates cryptographic defense-in-depth principles.
- **Missing Guard on Unsalted Encryption**:
  - `kdf: 'none'` was intended as a read-only backward compatibility fallback for decrypting legacy database records. However, because it was not locked behind an explicit flag (e.g. `allowInsecureKdf: true`) and not barred from the `encrypt()` code path, it remained available for newly minted records.

---

## 3. Required Remediation

1. **Switch Key Generation to Non-Extractable by Default**:
   - Change default `extractable` parameter to `false` in `generateAESKey`, `generateRSAKeyPair`, `generateECDHKeyPair`, and underlying submodule functions (`keyManager/symmetric.ts`, `keyManager/asymmetric.ts`).
   - Callers that explicitly require exportability (e.g. key backup utilities, key wrapping services) must explicitly pass `extractable = true`.
2. **Lock `kdf: 'none'` to Decryption-Only with Strict Opt-In**:
   - In `CWebCryptoEncryptionProvider` and `CNodeCryptoEncryptionProvider`, reject `kdf: 'none'` on the `encrypt()` code path with `ERR_INSECURE_KDF: Encryption with kdf: 'none' is disallowed.`
   - For decryption of legacy unsalted envelopes, permit `kdf: 'none'` only when `allowInsecureKdf: true` or when decrypting existing legacy records with an explicit deprecation warning.

---

## 4. Acceptance Criteria

- [x] `CKeyManager.generateAESKey()`, `generateRSAKeyPair()`, and `generateECDHKeyPair()` return non-extractable keys (`key.extractable === false`) by default.
- [x] Attempting to `encrypt()` with `kdf: 'none'` throws `ERR_INSECURE_KDF`.
- [x] Decrypting legacy envelopes with no KDF succeeds only when legacy support is enabled, with appropriate warning.
- [x] Existing tests requiring key export pass `extractable: true` explicitly.
- [x] All cryptographic unit tests in `packages/katlux-providers` pass.

