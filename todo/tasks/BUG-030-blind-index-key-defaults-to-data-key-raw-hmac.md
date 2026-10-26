# [BUG-030] Blind Index Defaults to Data Key with Raw Unstretched HMAC (Passphrase Compromise)

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Major / Security)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `AEncryptionProvider.ts`, `CSearchIndex.ts`
- **Related Files**: `packages/katlux-providers/services/EncryptionProvider/AEncryptedClientProvider.ts:47`, `packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts:118, 131-141`, `packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts:72-82`, `packages/katlux-providers/services/EncryptionProvider/types/context.ts:190`
- **Assignee**: Unassigned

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
