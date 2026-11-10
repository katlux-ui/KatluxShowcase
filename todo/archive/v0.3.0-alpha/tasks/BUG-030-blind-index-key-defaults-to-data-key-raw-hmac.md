# [BUG-030] Blind Index Defaults to Data Key with Raw Unstretched HMAC (Passphrase Compromise)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Major / Security)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `AEncryptionProvider.ts`, `CSearchIndex.ts`, `CKeyManager.ts`, `AEncryptedClientProvider.ts`
- **Related Files**: `packages/katlux-providers/services/DataProvider/AEncryptedClientProvider.ts`, `packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts`, `packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts`, `packages/katlux-providers/services/EncryptionProvider/CKeyManager.ts`, `packages/katlux-providers/services/EncryptionProvider/types/context.ts`
- **Assignee**: Closed

---

## Description

In `AEncryptionProvider.computeBlindIndex()`, if an explicit HMAC key is not configured, the function defaults to using the master data encryption key:
```ts
const keyMaterial = hmacKey || this._hmacKey || this.defaultKey
```

When `resolvedKey` is a string passphrase, it is imported directly into Web Crypto as raw HMAC key material without PBKDF2 stretching:
```ts
const keyBytes = typeof resolvedKey === 'string'
    ? new TextEncoder().encode(resolvedKey)
    : ...
const importedHmacKey = await subtle.importKey(
    'raw',
    keyBytes as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
)
```

### Attack Scenario:
1. The AES data encryption key derives from the passphrase using PBKDF2 (310k iterations).
2. The blind index HMAC key derives from the raw passphrase bytes with 0 stretching.
3. If an attacker acquires a single `_bidx` token for a known term (e.g. `computeBlindIndex('admin@corp.com')`), they can brute-force the passphrase via `HMAC-SHA256(passphrase, 'admin@corp.com')` on GPU at billions of attempts per second.
4. Discovering the passphrase immediately grants the attacker the AES key, transforming an index leak into a full data decryption compromise.
5. While documentation emphasizes strict key isolation, `types/context.ts:190` documents the fallback to `defaultKey` as an intended feature.

---

## Acceptance Criteria

1. **Mandatory Domain-Separated Key Derivation**:
   - If a string passphrase is used for blind indexing, it MUST NEVER be imported directly as raw HMAC key material.
   - It must be derived using HKDF / PBKDF2 with an explicit domain separation info string (`info: 'katlux-blind-index'`) and independent salt.
2. **Eliminate Unchecked Default Key Fallback**:
   - Throw an explicit error (`ERR_BIDX_MISSING_HMAC_KEY`) if `hmacKey` is not configured, requiring the developer to provide a dedicated HMAC key.
3. **Documentation & Types Cleanup**:
   - Remove misleading comments in `types/context.ts` that suggest sharing the AES data key with the blind index HMAC key.

---

## Resolution

- **Mandatory Domain-Separated Key Derivation**:
  - Implemented `CKeyManager.deriveBlindIndexHmacKey(keyMaterial)`: string passphrases are never imported directly as raw HMAC key material; they are derived into HMAC-SHA256 `CryptoKey`s using HKDF with an independent salt (`'katlux-blind-index-salt-v1'`) and explicit domain separation info (`info: 'katlux-blind-index'`).
  - Both `AEncryptionProvider.computeBlindIndex` and `CSearchIndex` delegate key resolution to `CKeyManager.deriveBlindIndexHmacKey`.
- **Elimination of Unchecked Default Key Fallback**:
  - Removed fallback to `defaultKey` in `AEncryptionProvider.computeBlindIndex`. If `hmacKey` is not provided, throws `[AEncryptionProvider] ERR_BIDX_MISSING_HMAC_KEY`.
  - Removed fallback to `encryption.key` in `AEncryptedClientProvider._initSearchIndex`. If `searchIndex: true` is configured without `hmacKey`, throws `[AEncryptedClientProvider] ERR_BIDX_MISSING_HMAC_KEY`.
  - In `CSearchIndex`, constructor throws `[CSearchIndex] ERR_BIDX_MISSING_HMAC_KEY` if key material is omitted or empty.
- **Documentation & Types Cleanup**:
  - Updated JSDoc on `IProviderEncryptionOptions.hmacKey` in `types/context.ts` to remove misleading references to defaulting to the encryption key, emphasizing that it is dedicated and required for search indexing.
- **Unit & Security Tests**:
  - Created `packages/katlux-providers/services/EncryptionProvider/blind-index-security.spec.ts` covering domain-separated HKDF derivation, verification that tokens do not match raw unstretched HMACs, parity across WebCrypto, NodeCrypto, and CSearchIndex, rejection of non-HMAC keys, and enforcement of `ERR_BIDX_MISSING_HMAC_KEY`.
  - All 606 tests pass across `EncryptionProvider/` and `DataProvider/`.
