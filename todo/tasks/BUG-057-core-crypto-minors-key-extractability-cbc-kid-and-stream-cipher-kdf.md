# [BUG-057] Core Encryption Minors: Default Key Extractability, `CWebCryptoAESCBCProvider` `kid`/`allowedKids` Enforcement, and Stream Cipher String Key KDF

- **Status**: `[x] CLOSED`
- **Priority**: `P2`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`CKeyManager`, `CWebCryptoAESCBCProvider`, `CWebCryptoStreamCipher`, `CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider`)
- **Related Files**:
  - `packages/katlux-providers/services/EncryptionProvider/CKeyManager.ts`
  - `packages/katlux-providers/services/EncryptionProvider/CWebCryptoAESCBCProvider.ts`
  - `packages/katlux-providers/services/EncryptionProvider/CWebCryptoStreamCipher.ts`
  - `packages/katlux-providers/services/EncryptionProvider/CWebCryptoEncryptionProvider.ts`
  - `packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.ts`

---

## 1. Problem Statement & Root Cause

Several minor cryptographic hygiene issues identified in the audit remain open across `CKeyManager`, `CWebCryptoAESCBCProvider`, and `CWebCryptoStreamCipher`:

### Issue A: `CKeyManager` Key Generation & Unwrapping Functions Still Default to `extractable: true`
In `CKeyManager.ts`:
- `importAESKey` (`L160`) defaults to `extractable: boolean = false`, and `generateAccountDataKey` defaults to `extractable: false`.
- However, `generateAESKey` (`L130`), `unwrapKey` (`L489`), `importPrivateKey` (`L288/313`), and `importPrivateKeyFromPEM` (`L370/402`) still default to `extractable: boolean = true`. Unwrapping a key via `CKeyManager.unwrapKey(wrapped, unwrappingKey)` without explicitly passing the 4th argument leaves the unwrapped `CryptoKey` extractable in browser memory.

### Issue B: `CWebCryptoAESCBCProvider` Drops `activeKid` on Encrypt and Skips `allowedKids` When `payload.kid` Is Missing
In `CWebCryptoAESCBCProvider.ts`:
1. In `encryptValue` (`L482`):
   ```ts
   const kid = options?.kid || options?.keyId || this._configuredKid
   ```
   It ignores `options?.activeKid` and `this.activeKid` (inherited from `AEncryptionProvider`). When a keyring (`keys` + `activeKid`) is configured on `CWebCryptoAESCBCProvider`, `this._configuredKid` is `undefined` and `encryptValue` **omits `kid` from the output envelope**!
2. In `decryptValue` (`L512-516`):
   ```ts
   if (allowedKids && allowedKids.length > 0) {
       if (payload.kid && !allowedKids.includes(payload.kid)) {
           throw new Error(`[CWebCryptoAESCBCProvider] Unauthorized key: kid '${payload.kid}' is not in allowedKids.`)
       }
   }
   ```
   Because of `if (payload.kid && ...)`, an envelope that omits `kid` (`payload.kid === undefined`) **bypasses `allowedKids` even in `strict: true` mode**! Moreover, `CWebCryptoAESCBCProvider.decryptValue` does not invoke `this._validateEnvelopeMetadata(payload, options)`.

### Issue C: `CWebCryptoStreamCipher` Treats 22–24 / 32-Character Alphanumeric Passphrases as Raw Base64 Keys & Uses a Static PBKDF2 Salt
In `CWebCryptoStreamCipher.ts:73-98` (`resolveWrappingKey`):
```ts
if (typeof resolved === 'string') {
    const trimmed = resolved.trim()
    if (trimmed.startsWith('base64:')) {
        return await CKeyManager.importAESKey(trimmed.slice(7), 'AES-KW', false)
    }
    try {
        return await CKeyManager.importAESKey(trimmed, 'AES-KW', false)
    } catch {
        // PBKDF2 fallback with static salt 'katlux:stream-cipher:kdf-salt'
    }
}
```
- Because `CKeyManager.fromBase64` strips whitespace and auto-pads `=`, any 22–24 character or 32-character alphanumeric passphrase string (e.g. `"MySuperSecretPassphrase1"`, which is 24 Base64 characters = 18 bytes, or a 22–24 char string decoding to 16 bytes / 32 char string decoding to 24 bytes) that decodes to 16, 24, or 32 bytes is **imported directly as a raw AES key with zero KDF**!
- Only strings explicitly prefixed with `'base64:'` (or `Uint8Array` / `ArrayBuffer` / `CryptoKey`) should bypass PBKDF2.

---

## 2. Proposed Solution

1. **Enforce `activeKid` and `_validateEnvelopeMetadata` in `CWebCryptoAESCBCProvider`**:
   - In `CWebCryptoAESCBCProvider.encryptValue` (`L482`), resolve `const kid = options?.kid || options?.keyId || options?.activeKid || this._configuredKid || this.activeKid`.
   - In `CWebCryptoAESCBCProvider.decryptValue` (`L500`), call `const metaErr = this._validateEnvelopeMetadata(payload, options); if (metaErr) throw metaErr`, and reject missing `payload.kid` when `strict: true` and `allowedKids` is non-empty.
2. **Fix String Key Handling in `CWebCryptoStreamCipher`**:
   - In `CWebCryptoStreamCipher.resolveWrappingKey` (`L73-98`), only import a string as a raw Base64 AES-KW key when it is explicitly prefixed with `'base64:'`; treat all unprefixed strings consistently as passphrases derived via PBKDF2.
3. **Review Default `extractable` Flags in `CKeyManager`**:
   - Update `CKeyManager.unwrapKey`, `importPrivateKey`, and `importPrivateKeyFromPEM` to default `extractable` to `false` (or document and preserve backward compatibility where tests explicitly export unwrapped keys).

---

## 3. Acceptance Criteria

- [x] `CWebCryptoAESCBCProvider` configured with `{ keys: { v1: key1, v2: key2 }, activeKid: 'v2' }` embeds `kid: 'v2'` in encrypted envelopes.
- [x] `CWebCryptoAESCBCProvider.decryptValue` in `strict: true` mode with `allowedKids: ['v2']` rejects an envelope whose `kid` field has been stripped (`payload.kid === undefined`).
- [x] `CWebCryptoStreamCipher` treats unprefixed strings (including 22/24/32-character alphanumeric passphrases) as passphrases via PBKDF2 unless prefixed with `'base64:'`.
- [x] Unit tests in `CWebCryptoAESCBCProvider.spec.ts` and `CWebCryptoStreamCipher.spec.ts` verify these behaviors.

