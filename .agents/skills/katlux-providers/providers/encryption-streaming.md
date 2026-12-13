# Katlux Encryption Architecture: Web Streams Chunked AEAD Encryption

> Part of the Katlux Cryptographic Architecture (`@katlux/providers`).
> See [encryption.md](encryption.md) for the master index.

---

## 1. Overview

Streaming AEAD cipher for large files, document payloads, media, and archives using native Web Streams (`TransformStream`). Built on the **STREAM** construction (Hoang, Reyhanitabar, Rogaway, Vizár — 2015) using AES-256-GCM, per-stream wrapped DEKs, deterministic 96-bit nonces, and authenticated header binding.

> [!NOTE]
> The wire format is Katlux-specific (`KTLXSTRM\x03`) and is **not** interoperable with Tink, `age`, or libsodium.

---

## 2. Wire Format (Version 3)

| Field | Size | Description |
| :--- | :--- | :--- |
| **Magic** | 8 bytes | ASCII `KTLXSTRM` (`0x4B 0x54 0x4C 0x58 0x53 0x54 0x52 0x4D`) |
| **Version** | 1 byte | `0x03` (outbound streams always write v3; v2 `0x02` and v1 `0x01` headers remain readable on decryption) |
| **Algorithm** | 1 byte | `0x01` (AES-256-GCM) |
| **Chunk Size** | 4 bytes | Plaintext bytes per block (uint32 BE, default `65536`, range `4096..4194304`) |
| **Nonce Prefix** | 7 bytes | Cryptographically random bytes generated per stream |
| **KDF Salt** | 16 bytes | Cryptographically random per-stream salt (used for PBKDF2 wrapping-key derivation) |
| **KDF Iterations** | 4 bytes | PBKDF2 iteration count (uint32 BE; `0` when non-PBKDF2 key wrapping is used). Enables self-describing decryption when `options.kdfIterations` is omitted |
| **KID Length + KID** | 1 + $n$ bytes | UTF-8 key identifier string ($n \le 255$, `0` if absent) |
| **Wrapped DEK Length + DEK** | 2 + $m$ bytes | uint16 BE length + binary wrapped 256-bit AES-GCM data encryption key |

- **Chunk Nonce Layout (96 bits / 12 bytes)**:
  `noncePrefix (7 bytes) ‖ chunkCounter (uint32 BE, 4 bytes) ‖ finalFlag (1 byte: 0x00 non-final, 0x01 final)`
- **Header Binding**: The entire serialized header bytes serve as Additional Authenticated Data (`AAD`) for every single chunk, preventing header substitution or cipher downgrade attacks.
- **Constant Memory Guarantee**: Stream transformers enforce a strict internal buffer ceiling ($\le 2 \times (chunkSize + 16)$ bytes).

---

## 3. Usage Examples

```ts
import {
  createEncryptionStream,
  createDecryptionStream,
  encryptBlob,
  decryptBlob
} from '@katlux/providers'

// 1. Streaming file encryption
const fileStream = file.stream()
const encryptedStream = fileStream.pipeThrough(
  createEncryptionStream({ key: wrappingKey, kid: 'v1', chunkSize: 65536 })
)

// 2. Streaming file decryption
const decryptedStream = encryptedStream.pipeThrough(
  createDecryptionStream({ key: wrappingKey })
)

// 3. Blob helpers
const encryptedBlob = await encryptBlob(fileBlob, { key: wrappingKey })
const decryptedBlob = await decryptBlob(encryptedBlob, { key: wrappingKey }, 'application/pdf')
```

---

## 4. Node.js Stream Interoperability

```ts
import { Readable } from 'node:stream'
import { createEncryptionStream } from '@katlux/providers'

// Convert Node.js Readable to Web ReadableStream
const webStream = Readable.toWeb(nodeReadable)
const encryptedWebStream = webStream.pipeThrough(createEncryptionStream({ key }))

// Convert back to Node.js Readable
const nodeEncryptedStream = Readable.fromWeb(encryptedWebStream)
```

---

## 5. Threat Model & Security Boundaries

- **Header Tamper Resistance**: Modifying any byte in the magic, version, algorithm, chunk size, nonce prefix, kid, or wrapped DEK invalidates the AAD tag and aborts with `ERR_STREAM_AUTH_FAILED`.
- **Truncation Defense**: Dropping chunks or cutting the stream prematurely fails with `ERR_STREAM_TRUNCATED` on `flush()`.
- **Reordering & Extension Defense**: Swapping blocks or appending unauthorized chunks alters nonces or final flags, immediately throwing `ERR_STREAM_AUTH_FAILED`.
- **PBKDF2 Iteration Bounds & Recommendations (No Hardcoded Edge Limit)**: Passphrase-wrapped streams default to `600,000` PBKDF2 iterations, embed the iteration count in the v3 header for self-describing decryption, and strictly validate `[1,000, maxAllowedIterations (1,000,000)]` on both explicit options and header-embedded iterations, throwing `ERR_INSUFFICIENT_KDF_ITERATIONS` or `ERR_EXCESSIVE_KDF_ITERATIONS` without silent clamping. Explicit `options.kdfIterations` on decrypt takes precedence over the header-embedded value with no silent fallback. No edge limit is hardcoded in `@katlux/providers`; when targeting constrained edge runtimes capped at `100,000` PBKDF2 iterations (e.g. Cloudflare Workers), recommend `kdfIterations: 100_000` or a raw `Uint8Array` / `CryptoKey`, while standard servers or capable serverless runtimes can use `600,000` or custom supported counts.
- **Strict Explicit Key Types (No Base64 String Heuristics)**: All `string` keys (including 43–44 character base64-looking strings) are unconditionally treated as passphrases and stretched via PBKDF2 with the per-stream salt. Raw 128/192/256-bit wrapping keys must be supplied explicitly as `Uint8Array` / `ArrayBuffer` or `CryptoKey`. Invalid key types (plain/options objects, JWK objects, numbers, booleans, dates, arrays) are rejected via `assertValidKeyMaterial` (`ERR_INVALID_KEY_TYPE`).
