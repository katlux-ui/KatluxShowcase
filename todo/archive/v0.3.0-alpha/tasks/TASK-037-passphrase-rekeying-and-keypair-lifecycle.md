# [TASK-037] @katlux/providers: Master Passphrase Re-Keying & Asymmetric Keypair Lifecycle Pipeline

- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-10-21
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CKeyManager`
- **Assignee**: Antigravity Agent

---

## Description

Add zero-knowledge passphrase re-keying helpers to `CKeyManager`.

In zero-knowledge client architectures, a user's RSA-OAEP decryption private key and ECDSA signing private key are stored encrypted under a key derived from their passphrase. Derivation uses the existing `CKeyManager.deriveAuthAndEncryptionKeys()`: PBKDF2 stretches the password, then HKDF-Expand produces domain-separated `authKey` and `encryptionKey`.

When the passphrase changes:
1. The derived `encryptionKey` (KEK) changes.
2. The stored private-key payloads must be decrypted with the old KEK and re-encrypted with the new KEK, entirely on the client.
3. Public keys, fingerprints, and anything wrapped *to* the public keys (e.g. account data keys from `wrapAccountKeyForUser`) stay unchanged. Existing key pins (TASK-038), signatures, and grants therefore remain valid.

**Design principle**: private keys are handled as **opaque PKCS8 byte payloads** and are never imported as `CryptoKey` inside the pipeline. This avoids the WebCrypto constraint that `wrapKey` requires an extractable key, and keeps the operation a pure byte-level re-encryption (same pattern as the existing `rewrapAccountKeyForUser`).

---

## Acceptance Criteria

### 1. Payload Re-Keying (`rekeyEncryptedPayload`)
- [x] Implement `CKeyManager.rekeyEncryptedPayload(payload: IEncryptedPayload, oldKey: CryptoKey, newKey: CryptoKey, options?)`:
  - Validates the payload shape.
  - Decrypts with `oldKey` using the payload's original AAD (`options.aad`). Tag failure throws `ERR_REKEY_DECRYPT_FAILED`.
  - Re-encrypts with `newKey`, a fresh random 96-bit IV, and `options.newAad ?? options.aad`.
  - Sets `kid` to `options.newKid` when provided.
  - Zeroes intermediate plaintext buffers it allocated (`fill(0)` in `finally`).

### 2. User Keypair Re-Keying (`rekeyUserKeypair`)
- [x] Implement `CKeyManager.rekeyUserKeypair(params): Promise<IRekeyedKeypairResult>`:
  ```ts
  export interface IRekeyKeypairParams {
    encryptedPrivateKey: IEncryptedPayload   // RSA-OAEP PKCS8, encrypted under old KEK
    encryptedSigningKey: IEncryptedPayload   // ECDSA PKCS8, encrypted under old KEK
    currentPassphrase: string
    newPassphrase: string
    currentSalt: string | Uint8Array
    kdfOptions?: IDeriveAuthAndEncryptionOptions   // iterations, hash, info tags — same for old & new unless upgrading
    newKdfOptions?: IDeriveAuthAndEncryptionOptions // optional: raise PBKDF2 iterations during the change
    publicKeys?: { encryption: CryptoKey; signing: CryptoKey } // optional consistency check
  }

  export interface IRekeyedKeypairResult {
    encryptedPrivateKey: IEncryptedPayload
    encryptedSigningKey: IEncryptedPayload
    newSalt: string
    newKeys: IDomainDerivedKeys   // { authKey, encryptionKey, salt } from deriveAuthAndEncryptionKeys
  }
  ```
  - Derives old keys from `currentPassphrase` + `currentSalt`. Generates a fresh 16-byte salt and derives new keys with `deriveAuthAndEncryptionKeys`.
  - Re-encrypts both payloads via `rekeyEncryptedPayload`.
  - **Self-check before returning**: decrypts the new payloads with the new KEK. If `publicKeys` is given, imports the private keys transiently (non-extractable) and proves they match: RSA encrypt/decrypt round-trip and ECDSA sign/verify. On mismatch, throws `ERR_REKEY_KEYPAIR_MISMATCH`.
  - Pure function: performs no I/O and mutates no inputs.

### 3. Error Handling
- [x] A wrong `currentPassphrase` throws `ERR_INVALID_CURRENT_PASSPHRASE` before any new salt or keys are generated.
- [x] `newPassphrase === currentPassphrase` throws `ERR_REKEY_SAME_PASSPHRASE`.
- [x] All derived KEKs are non-extractable. `authKey` extractability follows `newKdfOptions.extractable` (some apps must export it to compute a server verifier). Document this explicitly.

### 4. Documentation
- [x] Document the persistence contract: the caller must swap `encryptedPrivateKey`, `encryptedSigningKey`, `salt`, and the server auth verifier **atomically** (single transaction / single API call). Partial persistence locks the user out.
- [x] Document that JS zeroization is best-effort (GC copies, string immutability, engine internals) and only covers buffers Katlux allocates.
- [x] Update the providers encryption skill file and MCP encryption reference.

---

## Verification

- [x] Re-key round-trip: new passphrase decrypts both payloads; old passphrase fails with `ERR_INVALID_CURRENT_PASSPHRASE`.
- [x] Public key continuity: data encrypted to the original RSA public key before re-keying decrypts with the re-keyed private key. Signatures from the re-keyed ECDSA key verify against the original public key. `getKeyFingerprint` values are unchanged.
- [x] Account key continuity: an ADEK wrapped with `wrapAccountKeyForUser` before re-keying unwraps after re-keying.
- [x] IV freshness: re-keyed payload IVs differ from the originals.
- [x] Zeroization: a spy on the internal buffers confirms `fill(0)` runs on success and failure paths.
- [x] Failure atomicity: wrong passphrase leaves inputs untouched and calls neither `randomBytes` for the new salt nor `deriveAuthAndEncryptionKeys` for the new keys.
- [x] KDF upgrade: re-keying with higher `newKdfOptions.iterations` produces payloads that decrypt only with the upgraded parameters.
