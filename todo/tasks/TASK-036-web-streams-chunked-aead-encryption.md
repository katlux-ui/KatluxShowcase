# [TASK-036] @katlux/providers: Web Streams Chunked AEAD Encryption for Large Payloads

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v1.0.0-GA`
- **Component / Package**: `@katlux/providers` / `createEncryptionStream`, `createDecryptionStream`
- **Assignee**: Unassigned

---

## Description

Extend `@katlux/providers` with streaming AEAD encryption/decryption built on native Web Streams (`TransformStream`).

Field-level encryption covers short strings and JSON attributes. Large binary payloads (documents, media, archives) must be streamed to keep memory bounded in browser, edge, and server runtimes.

The design follows the **STREAM** construction (Hoang, Reyhanitabar, Rogaway, Vizár — 2015) as used by Google Tink's AES-GCM-HKDF streaming AEAD and libsodium `secretstream`:

1. **Per-stream data key**: every stream uses a fresh random 256-bit DEK, wrapped with the caller's key and stored in the header. Nonce reuse across streams is therefore impossible even though per-chunk nonces are deterministic.
2. **Valid 96-bit GCM nonces**: `noncePrefix (7 bytes) ‖ chunkCounter (uint32 BE, 4 bytes) ‖ finalFlag (1 byte)`.
3. **Truncation & extension defense**: the final-chunk flag is part of the nonce, so dropping trailing chunks or appending chunks fails authentication.
4. **Header binding**: the full serialized header is the AAD of every chunk, so algorithm, chunk size, `kid`, and wrapped DEK cannot be swapped.

> [!NOTE]
> The wire format is Katlux-specific and is **not** interoperable with Tink, `age`, or libsodium. This must be stated in the docs.

---

## Acceptance Criteria

### 1. Wire Format (version 1)
- [ ] Header layout (all integers big-endian):
  | Field | Size | Notes |
  | :--- | :--- | :--- |
  | Magic | 8 bytes | ASCII `KTLXSTRM` |
  | Version | 1 byte | `0x01` |
  | Algorithm | 1 byte | `0x01` = AES-256-GCM |
  | Chunk size | 4 bytes | Plaintext bytes per chunk; default `65536`, allowed range 4 KiB – 4 MiB |
  | Nonce prefix | 7 bytes | Random per stream |
  | `kid` length + `kid` | 1 + n bytes | UTF-8, max 255 bytes, `0` if absent |
  | Wrapped DEK length + wrapped DEK | 2 + n bytes | Output of `CKeyManager.wrapKey` |
- [ ] Each ciphertext chunk = `AES-GCM(DEK, nonce_i, plaintext_i, aad = headerBytes)` → `plaintext_i.length + 16` bytes.
- [ ] All non-final chunks carry exactly `chunkSize` plaintext bytes. The final chunk carries `0..chunkSize` bytes (an empty input produces a single empty final chunk).
- [ ] Hard limit of `2^32 - 1` chunks per stream; exceeding it throws `ERR_STREAM_TOO_LARGE`.

### 2. Encryption (`createEncryptionStream`)
- [ ] `createEncryptionStream({ key, kid?, chunkSize? }): TransformStream<Uint8Array, Uint8Array>`.
  - `key`: AES-GCM or AES-KW `CryptoKey` used only to wrap the per-stream DEK (existing `CKeyManager.wrapKey`). The caller's key may stay non-extractable.
  - The DEK is generated extractable only for the wrap step, then used exclusively for chunk encryption.
  - Re-chunks arbitrary input slices into fixed `chunkSize` blocks and holds back one block so the final one can be flagged on `flush()`.

### 3. Decryption (`createDecryptionStream`)
- [ ] `createDecryptionStream({ key | keyring }): TransformStream<Uint8Array, Uint8Array>`.
  - Parses and validates the header (magic, version, algorithm, chunk-size bounds). Unknown values throw `ERR_STREAM_UNSUPPORTED`.
  - Resolves the unwrap key by `kid` from a keyring when provided (consistent with the existing provider keyring).
  - Buffers one ciphertext chunk ahead so it knows which chunk is last; that chunk is decrypted with `finalFlag = 0x01`.
  - Tag failure → `ERR_STREAM_AUTH_FAILED`. EOF without a successfully authenticated final chunk → `ERR_STREAM_TRUNCATED`. Any data after the final chunk → `ERR_STREAM_AUTH_FAILED`.
- [ ] Document that plaintext for earlier chunks is emitted before the end of the stream is verified. Consumers must treat output as untrusted until the stream closes without error (e.g. write to a temp file and only commit on success).

### 4. Runtime Support & Helpers
- [ ] Single implementation over `crypto.subtle` via the existing `getSubtleCrypto()` helper. No separate `node:crypto` code path (Node ≥ 18 ships Web Streams and WebCrypto).
- [ ] Helpers: `encryptBlob(blob, opts): Promise<Blob>`, `decryptBlob(blob, opts): Promise<Blob>`, and docs for Node interop via `Readable.toWeb()` / `Readable.fromWeb()`.
- [ ] Zero new runtime dependencies.

### 5. Documentation
- [ ] Update the providers encryption skill file with the format table, threat model (truncation, reordering, header swap), and the "untrusted until close" caveat.

---

## Verification

- [ ] Round-trip: 0 bytes, 1 byte, exactly `chunkSize`, `chunkSize ± 1`, and 100 MB inputs decrypt byte-for-byte identical, with input fed in random slice sizes.
- [ ] Bounded memory: instrumented test asserts the transform never holds more than `2 × (chunkSize + 16)` bytes internally (no reliance on flaky heap measurements).
- [ ] Truncation: dropping the final chunk, or cutting at any chunk boundary, fails with `ERR_STREAM_TRUNCATED`.
- [ ] Extension: appending a valid chunk from another stream fails with `ERR_STREAM_AUTH_FAILED`.
- [ ] Reorder / tamper: swapping two chunks or flipping any byte in a chunk or header fails authentication.
- [ ] Nonce uniqueness: encrypting the same input twice with the same key yields different wrapped DEKs and nonce prefixes.
- [ ] Runtime: test suite passes in Vitest (Node) and in a Playwright browser context.
