# Katlux Encryption Architecture: Cross-Language Wire-Format & Interoperability Specification

> Part of the Katlux Cryptographic Architecture (`@katlux/providers`).
> See [encryption.md](encryption.md) for the master index.
> Live Showcase Spec: `/providers/encryption/wire-format`

---

## 1. JSON-Encoded UTF-8 Plaintext Serialization

Katlux **does not** seal raw unquoted UTF-8 strings:
- **Encrypt (`serializePlaintextToBytes`)**: Runs `JSON.stringify(value)` and encodes the resulting JSON text as UTF-8 bytes. For example, the string `'alice'` is sealed as the 7-byte UTF-8 sequence `'"alice"'` (with literal JSON quotes), `42` as `'42'`, and `{ email: 'a@b.io' }` as `'{"email":"a@b.io"}'`.
- **Decrypt (`parseDecryptedJsonSafely`)**: Decodes decrypted bytes as UTF-8, zeroes the plaintext buffer in `finally`, and runs `JSON.parse()`.

> [!WARNING]
> **External Writer Pitfall (`Malformed JSON payload`)**: If a Python, Go, Rust, Java, or SQL/ETL worker encrypts raw UTF-8 `"alice"` without JSON-encoding it first, AES-256-GCM authentication succeeds, but Katlux decryption throws `SyntaxError: Decryption failed: Malformed JSON payload.` Always `JSON.stringify` / `json.dumps` / `json.Marshal` values before UTF-8 sealing.

---

## 2. AES-256-GCM Ciphertext, Tag, IV & Streaming Boundaries

### Standard JSON Envelope (`IEncryptedPayload`)
| Field | Wire Encoding | Validation Rule |
| :--- | :--- | :--- |
| `__encrypted` | `true` (boolean) | Required discriminator for `isEncrypted()` and idempotent encryption. |
| `alg` | `'AES-GCM'` (symmetric default) | Checked against `allowedAlgorithms` when configured. |
| `iv` | Base64 of **exactly 12 random bytes** (96-bit nonce) | `decodeAndValidateAesGcmIv` rejects missing or non-12-byte IVs. |
| `ciphertext` | Base64 of `rawCiphertext \|\| 16-byte GCM tag` (WebCrypto layout), OR Base64 of raw ciphertext paired with detached Base64 `tag` | `combineCiphertextAndTag` appends detached `tag` if present and strictly requires a **16-byte (128-bit)** tag (rejects truncated tags). |
| `aad` / `aadScheme` | `aad: true`, `aadScheme: 'canonical-field-v1' \| 'request-context-v1' \| 'explicit'` | Envelopes with `aad: true` fail closed when the reader does not supply matching AAD bytes. |

### Streaming Wire Format Boundary (`KTLXSTRM\x03`)
`CWebCryptoStreamCipher` (`createEncryptionStream`, `encryptBlob`) uses a Katlux-specific chunked AEAD binary stream starting with ASCII magic `KTLXSTRM` + version byte `0x03`, authenticated header AAD, per-stream wrapped DEK, and deterministic 96-bit chunk nonces with 16-byte GCM tags. It is **not** interoperable with Tink STREAM, `age`, or libsodium secretstream. For cross-language exchange, use standard JSON `IEncryptedPayload` envelopes or implement the exact `KTLXSTRM\x03` header and chunk framing (see [encryption-streaming.md](encryption-streaming.md)).

---

## 3. Canonical Field AAD Grammar (`canonical-field-v1`) & DB Auto-Increment Pitfall

Field-level encryption (`encrypt(record, { fields })`, `encryptField`, and data providers) binds UTF-8 encoded Additional Authenticated Data constructed by `buildCanonicalFieldAad`:

```text
aad:<escapedBase>[|opt:<escapedExplicitAad>][|record:<escapedRecId>][|ctx:<sortedFields>]|field:<escapedFieldName>
```

### Exact Grammar Rules
1. **Percent-Escaping (`escapeAadComponent`)**: Escape all five structural delimiters before concatenation:
   - `%` -> `%25`
   - `|` -> `%7C`
   - `:` -> `%3A`
   - `=` -> `%3D`
   - `,` -> `%2C`
2. **Record ID Resolution**: Explicit `recordId` or `getRowId(row)`, otherwise checks `id`, `_id`, `uuid`, `key` in order. If missing, `null`, `undefined`, or `''`, the `|record:...` segment is omitted entirely.
3. **Context Fields (`aadFields`)**: Sorted lexicographically (`[...aadFields].sort()`), formatted as `<escapedField>=<typedValue>`, and joined with `,`.
4. **Type Tags (`serializeAadFieldValue`)**:
   - `string` -> `s:<escaped>`
   - `number` -> `n:<escaped>` (`-0` -> `n:-0`)
   - `boolean` -> `b:true` | `b:false`
   - `null` -> `null:`
   - `undefined` -> `u:`
   - `bigint` -> `bi:<escaped>`
   - `object` -> `o:<escaped(canonicalizeJson(val))>` (RFC 8785 JCS)
   - other -> `x:<escaped(String(val))>`
5. **Transport Decoupling**: Persisted field AAD sets `bindRequestContextAad: false` so HTTP method/URL context is never appended; records encrypted over `POST`/`PUT` decrypt cleanly on `GET`.

> [!CAUTION]
> **Relational Database Auto-Increment Primary-Key `INSERT` Pitfall**:
> If a client encrypts a new record **before** a relational database assigns an auto-increment primary key (`SERIAL` / `AUTO_INCREMENT` / `IDENTITY`), the record has no `id` at encryption time, so Katlux binds `aad:|field:email`. When the database assigns `id: 42` and returns `{ id: 42, email: { __encrypted: true, ... } }` on `SELECT` / `GET`, Katlux reconstructs `aad:|record:42|field:email` — causing an **AES-256-GCM authentication failure**!
> **Recommendation**: Always generate an **immutable client-side primary key** (e.g. `crypto.randomUUID()` UUIDv4 or UUIDv7) **before** encrypting fields so `record:<id>` is identical on write and every read. For legacy auto-increment schemas, bind an immutable client-generated correlation key via `getRowId` or encrypt server-side after the DB allocates the PK.

---

## 4. Salt Encoding Rules (`CKeyManager.resolveSalt`)

`resolveSalt(salt)` accepts `Uint8Array`, `ArrayBuffer`, or `string`:
- `Uint8Array` / `ArrayBuffer`: Used verbatim as raw binary bytes.
- `string` starting with `base64:`: Always Base64-decoded (prefix stripped) regardless of padding.
- `string` ending in `=` matching `/^[A-Za-z0-9+/]+={1,2}$/`: Auto-decoded as standard padded Base64.
- **Any other string**: Encoded as **UTF-8 text bytes** via `TextEncoder`.

> [!WARNING]
> **Unpadded 12-Byte & 24-Byte Base64 Salt Pitfall**:
> Standard Base64 encodings of byte lengths divisible by 3 — notably **12-byte** (16 Base64 chars) and **24-byte** (32 Base64 chars) salts from Go, Python, Rust, or Java services — have **no trailing `=`**. Passing them as a bare string causes `resolveSalt` to treat them as UTF-8 text instead of binary bytes, silently deriving a completely different key.
> **Rule**: Always pass binary salts as `Uint8Array` (e.g. `CKeyManager.fromBase64(b64)`) or as a `'base64:<encoded>'`-prefixed string.

---

## 5. External `lp1` Blind Index & Trigram Token Generation

External services writing or querying `*_bidx` or `*_trigrams` columns must match three exact steps:

1. **Normalization (`normalizeFilterValue`)**:
   - Convert value to string -> Unicode `NFKC` -> `.trim()`.
   - Case fold: `asciiFold` (if enabled), else `toLocaleLowerCase(locale)` (if `locale` set), else `.toLowerCase()`.
   - Strip stray combining dot above (`U+0307`) and fold Greek final sigma (`U+03C2` -> `U+03C3`), then apply any shared custom `normalizer`.
2. **UTF-8 Byte-Length `lp1` Framing (`computeBlindIndex`)**:
   ```text
   "${byteLen(kid)}:${kid}|${byteLen(field)}:${field}|${byteLen(type)}:${type}|${byteLen(val)}:${normalizedVal}"
   ```
   - `byteLen(s)` is **UTF-8 byte length** (not UTF-16 code units).
   - `type` is `'eq'` (exact blind index) or `'tri'` (trigrams: deduplicated 3-character sliding-window slices of `normalizedVal`, or `[normalizedVal]` when length `<= 3`).
   - In `IBlindIndexKeyring`, `CSearchIndex`, and `rewriteEncryptedFilters`, `kid` is empty `""` (`0:`) because each keyring `kid` already maps to a distinct HMAC key.
   - Output is 64-character lowercase hex `HMAC-SHA256` (or `${tag}:${hex}` when `versionTag` is enabled).
3. **HMAC Key Convention**:
   - **Recommended for cross-language setups**: Use a **raw 32-byte binary HMAC key** (`Uint8Array` / `Buffer`). Katlux imports binary `hmacKey` material directly as a raw HMAC-SHA256 key, so Python/Go/Rust/Java workers use the exact same 32 bytes directly.
   - **String `hmacKey` two-stage derivation (`deriveBlindIndexHmacKey`)**: If a string `hmacKey` is used, Katlux runs:
     1. **Stage 1 — PBKDF2-HMAC-SHA256**: password = UTF-8 string bytes, salt = UTF-8 `'katlux-blind-index-salt-v1'`, iterations = `kdfIterations` (default `600,000`), output = 256 bits (`masterBits`).
     2. **Stage 2 — HKDF-SHA256**: IKM = `masterBits`, salt = UTF-8 `'katlux-blind-index-salt-v1'`, info = UTF-8 `'katlux-blind-index'`, output = 256-bit HMAC-SHA256 key.
