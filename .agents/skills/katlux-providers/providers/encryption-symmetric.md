# Katlux Encryption Architecture: Symmetric Cipher Providers

> Part of the Katlux Cryptographic Architecture (`@katlux/providers`).
> See [encryption.md](encryption.md) for the master index.

---

## 1. Overview of Symmetric Providers

| Provider | Algorithm | Environment | Primary Use Case |
| :--- | :--- | :--- | :--- |
| `CWebCryptoEncryptionProvider` | AES-GCM-256 | Browser, Node.js & Edge Isolates (Async) | Modern Web Crypto standard (`crypto.subtle`), built-in AEAD integrity, PBKDF2/HKDF support, Cloudflare Workers compatible |
| `CWebCryptoAESCBCProvider` | AES-CBC-256 + HMAC-SHA-256 | Browser, Node.js & Edge Isolates (Async) | Legacy compliance, Encrypt-then-MAC authentication |
| `CNodeCryptoEncryptionProvider` | AES-GCM-256 | Node.js Server Only (Sync/Async) | Zero-microtask synchronous Node.js server routes via `node:crypto` |

---

## 2. `CWebCryptoEncryptionProvider` (AES-GCM-256)

Standard native Web Crypto implementation using AES-GCM with a 128-bit authentication tag and a 96-bit random IV.

> [!TIP]
> **Canonical Factory Pattern (`EncryptionProviderFactory`)**: Prefer `EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.*, ... })` (or named factories `.aesGcm()`, `.aesCbc()`, `.node()`, or class static constructors like `CWebCryptoEncryptionProvider.create(options)`). `algorithm` is strictly typed (`EEncryptionAlgorithm` / `TProviderEncryptionAlgorithm`) and infers the concrete provider class return type. If using `new CWebCryptoEncryptionProvider(key, options)`, always pass `key` as the **first argument**; passing an options object as `key` throws `ERR_INVALID_KEY_TYPE`.

### Basic Usage (Raw 32-Byte DEK / Unwrapped `CryptoKey` ADEK)
```ts
import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

// Recommended for row, field, and datatable encryption:
// Supply a raw 32-byte binary DEK (Uint8Array / Buffer) or an unwrapped non-extractable CryptoKey ADEK.
// Raw 32-byte keys and CryptoKeys bypass KDF automatically (zero PBKDF2 overhead & zero salt-budget usage).
// Reserve PBKDF2 for user-passphrase KEK derivation via CKeyManager.deriveAuthAndEncryptionKeys.
const dek = Buffer.from(process.env.DATA_KEY_BASE64!, 'base64') // or unwrapped CryptoKey ADEK on the client

const cipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_GCM,
  // Server-side: decode a 32-byte Buffer from server-only useRuntimeConfig().dataEncryptionKey or process.env (never runtimeConfig.public).
  // Client-side: return an unwrapped non-extractable CryptoKey ADEK or 32-byte Uint8Array from an async session/KMS callback.
  key: () => useAuth().getUnwrappedAccountDataKey(), // or dek on the server
  kid: 'tenant-v1'
})

// Shorthand static factory / static constructor / 2-arg constructor equivalents:
// const cipher = EncryptionProviderFactory.aesGcm({ key: dek, kid: 'tenant-v1' })
// const cipher = CWebCryptoEncryptionProvider.create({ key: dek, kid: 'tenant-v1' })
// const cipher = new CWebCryptoEncryptionProvider(dek, { kid: 'tenant-v1' })

// Encrypt arbitrary object, array, or string:
const envelope = await cipher.encrypt({ ssn: '123-45-6789', salary: 150000 })

// Decrypt back to original structure:
const data = await cipher.decrypt(envelope)
```

> [!IMPORTANT]
> **Production Key Security**: Never hardcode secret passphrases or keys in frontend bundles, source code, or `useRuntimeConfig().public` (which is sent to every browser). Always source credentials dynamically from server-only runtime config (`useRuntimeConfig()`) / environment variables (`process.env`), KMS key agreement, authenticated sessions, or interactive user prompts.

> [!WARNING]
> **Raw 32-Byte DEKs vs. PBKDF2 Salt-Derivation DoS Budget (`maxSaltDerivations` -> `ERR_KDF_SALT_LIMIT_EXCEEDED`)**:
> - **Reserve PBKDF2 for KEKs, not row encryption**: Use `CKeyManager.deriveAuthAndEncryptionKeys` (PBKDF2) to derive a Key Encryption Key (KEK) from a human passphrase, then unwrap a 32-byte Data Encryption Key (DEK / ADEK) for encrypting database rows and datatable fields.
> - **Why direct passphrase PBKDF2 breaks multi-session / serverless datatable pages**: Passing a passphrase string with `kdf: 'pbkdf2'` directly to row encryption causes every new provider instance (browser sessions, serverless cold starts, or `perRowSalt: true` migrations) to generate a distinct random 16-byte salt. Batch decryption enforces a PBKDF2 DoS budget of **`DEFAULT_MAX_SALT_DERIVATIONS = 5`** distinct uncached salts in `strict: true` mode (and **`20`** in non-strict mode, configurable via `maxSaltDerivations`), rejecting overflow with **`ERR_KDF_SALT_LIMIT_EXCEEDED`**. Once a dataset spans more than 5 sessions (`strict: true`) or 20 sessions (non-strict), decrypting a single 25–50 row datatable page trips `ERR_KDF_SALT_LIMIT_EXCEEDED` and incurs multi-second CPU latency deriving millions of PBKDF2 rounds.
> - **Edge / Serverless `kdfIterations` (No Hardcoded Limit)**: `kdfIterations` defaults to `600,000` (enforced `[1,000, maxAllowedIterations (1,000,000)]` without silent clamping; saltless `PBKDF2`/`HKDF` envelopes throw `ERR_MISSING_KDF_SALT`; inbound decryption caches are strictly isolated from outbound encryption caches). On constrained edge runtimes capped at `100,000` PBKDF2 rounds (e.g., Cloudflare Workers), prefer raw 32-byte DEKs / `CryptoKey` instances, `kdf: 'hkdf'` (for high-entropy secrets), or `kdfIterations: 100_000`.

---

## 3. `CWebCryptoAESCBCProvider` (AES-CBC-256 + HMAC-SHA-256)

Combines AES-CBC-256 with HMAC-SHA-256 in a secure **Encrypt-then-MAC** construction for legacy environments. The HMAC tag authenticates canonically length-framed inputs (`domain/version`, `alg`, `iv`, `ciphertext`, explicit `aadPresent` flag, and `aadBytes`) before CBC decryption so AAD stripping, addition, or boundary-shifting attacks always fail MAC verification prior to decryption.

```ts
import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

const legacyDek = Buffer.from(process.env.LEGACY_CIPHER_KEY_BASE64!, 'base64')
const cbcCipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_CBC,
  key: legacyDek,
  kid: 'legacy-v1'
})

// Shorthand / static constructor equivalents:
// const cbcCipher = EncryptionProviderFactory.aesCbc({ key: legacyDek, kid: 'legacy-v1' })
// const cbcCipher = CWebCryptoAESCBCProvider.create({ key: legacyDek, kid: 'legacy-v1' })

const envelope = await cbcCipher.encrypt('sensitive-data')
const decrypted = await cbcCipher.decrypt(envelope)
```

---

## 4. `CNodeCryptoEncryptionProvider` (Node.js Sync/Async)

Synchronous, zero-microtask AES-GCM encryption using native `node:crypto`. 100% binary-interoperable with `CWebCryptoEncryptionProvider`.

> [!NOTE]
> **Node.js vs. V8 Edge Isolates (Cloudflare Workers)**: `CNodeCryptoEncryptionProvider` requires Node.js `node:crypto`. On V8 isolate edge runtimes (`workerd` / Cloudflare Workers, Deno, Bun), use `CWebCryptoEncryptionProvider` lazily inside request handlers (never calling `crypto.getRandomValues()` in global module scope), or keep `decryptOnSSR: false` with zero Worker DEKs for true Zero-Knowledge E2EE.

### Synchronous Server Route Example
```ts
import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

// Decode a raw 32-byte Buffer DEK so serverless cold starts bypass PBKDF2 and salt-budget caps.
// Return type is inferred directly as CNodeCryptoEncryptionProvider (no cast required):
const serverDek = Buffer.from(process.env.SERVER_ENCRYPTION_KEY_BASE64!, 'base64')
const nodeCipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.NODE_CRYPTO,
  key: serverDek,
  kid: 'server-v1'
})

// Shorthand / static constructor equivalents:
// const nodeCipher = EncryptionProviderFactory.node({ key: serverDek, kid: 'server-v1' })
// const nodeCipher = CNodeCryptoEncryptionProvider.create({ key: serverDek, kid: 'server-v1' })

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  // Zero microtask delay (pass per-call IEncryptionContext options such as fields / baseAad / aad):
  const encrypted = nodeCipher.encryptSync(body, { fields: ['taxId'], baseAad: 'tenant:corp' })
  return encrypted
})
```

- **Strict IV & Tag Enforcement**: All AES-GCM decryption paths (`CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider`, `CRSAEncryptionProvider`, and `CECDHEncryptionProvider`) strictly enforce a 12-byte (96-bit) IV (`iv.byteLength === 12`) and a 16-byte (128-bit) GCM authentication tag, rejecting non-12-byte IVs and truncated tags (e.g. 12, 8, or 4 bytes).
- **AES-GCM 96-Bit Random IV Rotation Bound (NIST SP 800-38D)**: Rotate symmetric AES-GCM DEKs via keyrings (`keys` / `activeKid`) and `reencryptDataset` well before $2^{32}$ (~4.29 billion) field encryptions per key to keep random 96-bit IV collision probability within NIST SP 800-38D bounds.

---

## 5. Built-in Keyring & Multi-Key Rotation

Katlux cipher providers natively support multi-key keyrings for zero-downtime rotation.

```ts
import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

const cipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_GCM,
  keys: {
    'k2025': oldKey,
    'k2026': newKey
  },
  activeKid: 'k2026' // All outbound encryption uses k2026
})

// Static constructor equivalent:
// const cipher = CWebCryptoEncryptionProvider.create({ keys: { k2025: oldKey, k2026: newKey }, activeKid: 'k2026' })

// Outbound encryption automatically tags kid: 'k2026':
const newEnvelope = await cipher.encrypt(data)

// Decryption dynamically routes through keys[envelope.kid]:
const oldDecrypted = await cipher.decrypt(legacyEnvelope) // Decrypts with k2025
const newDecrypted = await cipher.decrypt(newEnvelope)    // Decrypts with k2026

// Dynamic runtime rotation:
cipher.setKeyring({ 'k2026': newKey, 'k2027': nextKey }, 'k2027')

// Concurrent warmup:
await cipher.warmupKey()
```

- **Whitelist Enforcement**: Envelopes carrying an unknown `kid` not present in `allowedKids` (defaults to `Object.keys(keys)`) are rejected with `Unauthorized key: kid '${payload.kid}' is not in allowedKids`.

---

## 6. Strict Decryption & Whitelisting

When `strict: true` is enabled:
- **Plaintext Injection Prevention**: If any designated sensitive field is unencrypted plaintext, decryption immediately throws a security violation error.
- **Algorithm Whitelisting**: Restricts accepted decryption algorithms to `allowedAlgorithms` (defaults to `['AES-GCM']`).

---

## 7. Dynamic Authenticated Additional Data (AAD)

> [!NOTE]
> `baseAad`, `aadFields`, and `aad` are **per-call** `IEncryptionContext` options (and `recordId` / `fieldName` are **per-call** `IFieldEncryptionContext` options for `encryptField()` / `decryptField()`), **not** cipher constructor options. On `encrypt(record, options)`, `aadFields` is applied during field-level encryption (`fields` or `valueEncryption: true`).

```ts
import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

const cipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_GCM,
  key: myKey
})

// Given record = { id: 'REC-42', salary: 150000, org_id: 101, department_id: 'finance' }
// Automatically binds: aad:tenant%3Acorp|record:REC-42|ctx:department_id=s%3Afinance,org_id=n%3A101|field:salary
const envelope = await cipher.encrypt(record, {
  fields: ['salary'],
  baseAad: 'tenant:corp',
  aadFields: ['org_id', 'department_id'] // Binds sibling record fields into AAD
})
```

Transposition (moving the ciphertext to a different record or column) causes GCM tag verification to fail immediately.

## 8. Request Context AAD Binding (`bindRequestContextAad`)

Outer transport envelopes can optionally bind the HTTP request method and canonical normalized URL into AEAD AAD (`req:${method}:${normalizedUrl}`) to prevent replay attacks and cross-endpoint payload redirection. Request-context AAD applies **exclusively** to outer transport envelopes and is never bound into persisted field-level envelopes (`fields`, `valueEncryption: true`, `encryptField`/`decryptField`), ensuring records written over `POST`/`PUT` decrypt cleanly when fetched over `GET`:

```ts
import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

const cipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_GCM,
  key: myKey
})

// Outbound request bodies bind canonical URL and method (all query params preserved by default):
const payload = await cipher.encrypt(data, {
  bindRequestContextAad: true, // default: false (opt-in)
  method: 'POST',
  url: '/api/transfers?b=2&a=1&_t=1730000000'
})
// Bound AAD: req:POST:/api/transfers?_t=1730000000&a=1&b=2 (query keys sorted; cb, timestamp, _, _t preserved)

// Opt in to stripping specific query parameters during AAD URL normalization:
const strippedPayload = await cipher.encrypt(data, {
  bindRequestContextAad: true,
  aadStripQueryParams: ['_t', 'utm_*'],
  method: 'POST',
  url: '/api/transfers?b=2&a=1&_t=1730000000&utm_source=email'
})
// Bound AAD: req:POST:/api/transfers?a=1&b=2

// Standalone URL normalization helper (AEncryptionProvider.normalizeUrl / normalizeUrl):
// normalizeUrl(url, { stripQueryParams: ['_t', 'utm_*'] }) // INormalizeUrlOptions
```

> **Decoupling Rule**: Persistent entity and field-level ciphertext envelopes (`fields` / `valueEncryption`) bind entity identity (`record:<id>|field:<name>`), NOT transient transport methods or URLs. This ensures resources encrypted during `POST` remain seamlessly readable when fetched via `GET`.
