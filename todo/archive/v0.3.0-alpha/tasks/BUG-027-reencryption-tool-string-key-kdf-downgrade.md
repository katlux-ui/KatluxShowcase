# [BUG-027] Re-encryption Tool Downgrades String Key KDF to Unsalted Single SHA-256

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Major / Security)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `reencryptDataset.ts`
- **Related Files**: `packages/katlux-providers/services/EncryptionProvider/reencryptDataset.ts:66-78, 258-270`
- **Assignee**: AI Agent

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

---

## Resolution

- **PBKDF2 / HKDF Derivation for Passphrases**:
  - Refactored `resolveKeyringKey` in `reencryptDataset.ts` to derive symmetric AES-GCM keys from string passphrases using `CKeyManager.deriveKey` with standard PBKDF2 (310,000 iterations and cryptographic salt) matching `AEncryptionProvider` and `CWebCryptoEncryptionProvider`.
  - For source envelopes, reads `envelope.salt`, `envelope.kdf`, and `envelope.iter` to derive the matching key. Key derivation results are cached across envelopes sharing identical salt/KDF parameters.
  - Added `kdf?: 'pbkdf2' | 'hkdf' | 'none'`, `kdfIterations?: number`, and `kdfSalt?: string | Uint8Array` to `IReencryptBatchOptions`.
- **Envelope KDF Metadata Consistency**:
  - When target key is a string passphrase, generates a fresh random 16-byte salt (or uses configured `kdfSalt`) and sets `kdf: 'pbkdf2'`, `iter: 310000`, and `salt` on the new envelope.
  - When target key is a raw `CryptoKey` or `Uint8Array`, old KDF/salt metadata is stripped from the new envelope.
  - In `reencryptDataset`, pre-generates a single shared salt across all pagination batches for dataset migrations with string target keys, ensuring high decryption cache performance.
- **Automated Tests**:
  - Added 4 unit tests in `reencryptDataset.spec.ts` (21 tests total passing) verifying string-to-string passphrase migration, raw key to string passphrase migration, string passphrase to raw key migration, and orchestrator multi-batch target salt sharing.
  - Verified that all re-encrypted envelopes can be successfully decrypted by `CWebCryptoEncryptionProvider` with default PBKDF2 settings.
- **Documentation**:
  - Updated `.agents/skills/katlux-providers/providers/encryption-key-management.md` and marked `BUG-027` as closed in `todo/INDEX.md`.
