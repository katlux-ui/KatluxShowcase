# [BUG-027] Re-encryption Tool Downgrades String Key KDF to Unsalted Single SHA-256

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Major / Security)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `reencryptDataset.ts`
- **Related Files**: `packages/katlux-providers/services/EncryptionProvider/reencryptDataset.ts:66-78, 258-270`
- **Assignee**: Unassigned

---

## Description

Inside `reencryptDataset.ts:66-78`, the `resolveKeyringKey()` helper function handles string passphrase keys using raw unsalted SHA-256:
```ts
if (typeof resolved === 'string') {
    const phraseBytes = textEncoder.encode(resolved)
    try {
        const hash = await subtle.digest('SHA-256', phraseBytes)
        return await subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
    } finally {
        phraseBytes.fill(0)
    }
}
```

### Security Implications:
1. **Source Envelope Decryption Failure**: Any existing envelope encrypted using standard PBKDF2 stretching (310,000 iterations) fails to open because `sourceKey` is derived with raw `SHA-256`.
2. **Cryptographic Downgrade Attack**: When migrating to a string target key, `reencryptBatch` copies the old salt but replaces the key material with the single SHA-256 digest.
3. The newly re-encrypted dataset drops from **310,000 PBKDF2 iterations** down to **1 iteration of unsalted SHA-256**, severely degrading security and leaving the data vulnerable to fast offline dictionary attacks.

---

## Acceptance Criteria

1. **Enforce PBKDF2 / HKDF for String Passphrases**:
   - `reencryptBatch` must derive keys from string passphrases using the standard KDF configuration (PBKDF2 with 310,000 iterations and cryptographic salt) matching `AEncryptionProvider`.
   - Alternatively, reject raw string passphrases in the keyring and require callers to provide pre-imported `CryptoKey` instances or an explicit KDF configuration.
2. **Envelope KDF Metadata Consistency**:
   - Newly re-encrypted envelopes must retain valid KDF metadata (`kdf: 'pbkdf2'`, `iter: 310000`, `salt`).
3. **Automated Unit Tests**:
   - Verify in `reencryptDataset.spec.ts` that envelopes migrated from string keys can be successfully decrypted by `CWebCryptoEncryptionProvider` with default PBKDF2 settings.
