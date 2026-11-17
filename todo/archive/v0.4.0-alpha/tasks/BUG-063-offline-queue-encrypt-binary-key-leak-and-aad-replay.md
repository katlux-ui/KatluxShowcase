# [BUG-063] Offline Queue (`RequestQueue`) Persists Plaintext Encryption Keys in Browser Storage for Binary Payloads (`encryptBinary: true`) & Fails on `CryptoKey` / Request AAD

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Security / Critical)`
- **Package**: `@katlux/providers`
- **Created**: `2026-11-11`
- **Related Files**:
  - `packages/katlux-providers/services/RequestProvider/RequestProvider.ts` (`L506-L518`)
  - `packages/katlux-providers/services/RequestProvider/RequestQueue.ts` (`L380-L387`, `L771-L776`)
  - `packages/katlux-providers/services/RequestProvider/bug046-server-dedup-abort.spec.ts` (`L314`)

---

## 1. Summary & Security Impact

When `encryptBinary: true` is enabled on a queued request (`queue: true`) with a binary or form body (`FormData`, `Blob`, `ArrayBuffer`, `URLSearchParams`), `RequestProvider.registerRequest` encrypts the serialized body and wraps it as:

```typescript
effectiveBody = {
	__katlux_encrypted_binary_payload: true,
	payload: encryptedPayload,
	encryption: encOptions
}
```

`RequestQueue.enqueue` then serializes `options.body` via `JSON.stringify` (`RequestQueue.ts:380-387`) and persists the record to `localStorage` or `IndexedDB`.

This causes three critical failures:
1. **Plaintext Key Material Leak in Persistent Storage**:
   - `encOptions` contains `key` (the raw passphrase or secret string). Persisting `encryption: encOptions` writes the encryption passphrase in plaintext right alongside the ciphertext in `localStorage` / `IndexedDB`. Any attacker or script with read access to browser storage obtains both the encrypted file and the master passphrase.
2. **`CryptoKey` Non-Serializability**:
   - When `encOptions.key` is a WebCrypto `CryptoKey` instance or a `CKeyManager` / async key provider function, `JSON.stringify` serializes `CryptoKey` as `{}` (or strips functions), making the queued upload permanently unreplayable after reload or flush.
3. **Request AAD Context Mismatch on Flush**:
   - During enqueue (`RequestProvider.ts:509-512`), `cipherProvider.encrypt` is called with `this.buildEncryptionContext(encOptions, effectiveUrl, method, isServer)`.
   - During flush (`RequestQueue.ts:774-775`), `cipher.decrypt(rawBody.payload)` is called **without** any encryption context (`AAD`), causing decryption to fail with an authentication tag error whenever request AAD binding is enabled.

---

## 2. Proposed Fix

1. **Never Persist Key Material or `encOptions` in `RequestQueue`**:
   - Strip `encryption` (and `key`) from the serialized queue envelope. Store only non-sensitive metadata required for replay: `{ __katlux_encrypted_binary_payload: true, payload: encryptedPayload, kid?: encOptions.kid }`.
2. **Resolve Cipher Provider & Key Material at Flush Time**:
   - Register a live cipher/decryptor resolver callback on `RequestQueue` (similar to `_headerProvider`), or resolve the active `RequestProvider` / `CKeyManager` instance by `kid` at the moment `executeRequest` flushes the queued item.
3. **Preserve Request AAD Context on Flush**:
   - Reconstruct and pass the matching `IEncryptionContext` (URL, method, `kid`, custom `aad`) into `cipher.decrypt(rawBody.payload, context)` during `RequestQueue.executeRequest`.

---

## 3. Acceptance Criteria

- [x] Inspecting the raw serialized JSON in `localStorage` / `IndexedDB` for a queued `encryptBinary: true` request must **never** contain the secret key or passphrase string.
- [x] Queued binary uploads encrypted with a `CryptoKey` or `CKeyManager` key provider replay and decrypt cleanly on `RequestQueue.flushAll()`.
- [x] Queued binary uploads encrypted with request AAD enabled (`aad` / `bindRequestContext`) decrypt and reconstitute into `FormData` / `Blob` / `ArrayBuffer` without authentication errors on flush.
- [x] Unit tests in `bug046-server-dedup-abort.spec.ts` and `RequestQueue.encryption.spec.ts` explicitly assert that `JSON.stringify(RequestQueue.getQueue())` does not contain the secret key material.

