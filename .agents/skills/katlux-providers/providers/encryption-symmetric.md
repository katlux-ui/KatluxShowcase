# Katlux Encryption Architecture: Symmetric Cipher Providers

> Part of the Katlux Cryptographic Architecture (`@katlux/providers`).
> See [encryption.md](encryption.md) for the master index.

---

## 1. Overview of Symmetric Providers

| Provider | Algorithm | Environment | Primary Use Case |
| :--- | :--- | :--- | :--- |
| `CWebCryptoEncryptionProvider` | AES-GCM-256 | Browser & Server (Async) | Modern Web Crypto standard, built-in AEAD integrity, PBKDF2/HKDF support |
| `CWebCryptoAESCBCProvider` | AES-CBC-256 + HMAC-SHA-256 | Browser & Server (Async) | Legacy compliance, Encrypt-then-MAC authentication |
| `CNodeCryptoEncryptionProvider` | AES-GCM-256 | Server (Sync/Async) | Zero-microtask synchronous server routes via `node:crypto` |

---

## 2. `CWebCryptoEncryptionProvider` (AES-GCM-256)

Standard native Web Crypto implementation using AES-GCM with a 128-bit authentication tag and a 96-bit random IV.

> [!TIP]
> **Canonical Factory Pattern (`EncryptionProviderFactory`)**: Prefer `EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.*, ... })` (or named factories `.aesGcm()`, `.aesCbc()`, `.node()`, or class static constructors like `CWebCryptoEncryptionProvider.create(options)`). `algorithm` is strictly typed (`EEncryptionAlgorithm` / `TProviderEncryptionAlgorithm`) and infers the concrete provider class return type. If using `new CWebCryptoEncryptionProvider(key, options)`, always pass `key` as the **first argument**; passing an options object as `key` throws `ERR_INVALID_KEY_TYPE`.

### Basic Usage
```ts
import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

const cipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_GCM,
  // Server-side: use process.env.DATA_KEY or server-only useRuntimeConfig().dataEncryptionKey (never runtimeConfig.public).
  // Client-side: use an async session/KMS callback, e.g. async () => await fetchSessionKey()
  key: () => useRuntimeConfig().dataEncryptionKey, // server-only runtimeConfig, process.env.DATA_KEY, or client session callback
  kid: 'tenant-v1',
  kdf: 'pbkdf2', // 'pbkdf2' or 'hkdf' for derivation (raw 256-bit keys bypass KDF; 'none' is decryption-only with allowInsecureKdf: true)
  kdfIterations: 600000
})

// Shorthand static factory / static constructor / 2-arg constructor equivalents:
// const cipher = EncryptionProviderFactory.aesGcm({ key: process.env.DATA_KEY, kid: 'tenant-v1', kdf: 'pbkdf2', kdfIterations: 600000 })
// const cipher = CWebCryptoEncryptionProvider.create({ key: process.env.DATA_KEY, kid: 'tenant-v1', kdf: 'pbkdf2', kdfIterations: 600000 })
// const cipher = new CWebCryptoEncryptionProvider(process.env.DATA_KEY, { kid: 'tenant-v1', kdf: 'pbkdf2', kdfIterations: 600000 })

// Encrypt arbitrary object, array, or string:
const envelope = await cipher.encrypt({ ssn: '123-45-6789', salary: 150000 })

// Decrypt back to original structure:
const data = await cipher.decrypt(envelope)
```

> [!IMPORTANT]
> **Production Key Security**: Never hardcode secret passphrases or keys in frontend bundles, source code, or `useRuntimeConfig().public` (which is sent to every browser). Always source credentials dynamically from server-only runtime config (`useRuntimeConfig().dataEncryptionKey`) / environment variables (`process.env`), KMS key agreement, authenticated sessions, or interactive user prompts.

> [!NOTE]
> **PBKDF2 Iteration Recommendations (`kdfIterations`, No Hardcoded Edge Limit)**: `kdfIterations` defaults to `600,000` (OWASP recommendation for browser E2EE and standard servers) and is validated within `[1,000, maxAllowedIterations (1,000,000)]` without silent clamping (`ERR_INSUFFICIENT_KDF_ITERATIONS` / `ERR_EXCESSIVE_KDF_ITERATIONS`). Saltless `PBKDF2`/`HKDF` envelopes are rejected with `ERR_MISSING_KDF_SALT`, and inbound decryption caches are strictly isolated from outbound encryption caches. `@katlux/providers` does not hardcode an edge limit: if the developer specifies no custom requirements, use `600,000` for browsers/standard servers and recommend `kdfIterations: 100_000` (respected even when `kdf` is omitted), `kdf: 'hkdf'`, or a raw 32-byte key / `CryptoKey` on constrained edge runtimes (such as Cloudflare Workers capped at `100,000`), while developers with capable server/serverless environments can configure any supported count.

---

## 3. `CWebCryptoAESCBCProvider` (AES-CBC-256 + HMAC-SHA-256)

Combines AES-CBC-256 with HMAC-SHA-256 in a secure **Encrypt-then-MAC** construction for legacy environments. The HMAC tag authenticates canonically length-framed inputs (`domain/version`, `alg`, `iv`, `ciphertext`, explicit `aadPresent` flag, and `aadBytes`) before CBC decryption so AAD stripping, addition, or boundary-shifting attacks always fail MAC verification prior to decryption.

```ts
import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

const cbcCipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_CBC,
  key: process.env.LEGACY_CIPHER_KEY,
  kid: 'legacy-v1',
  kdf: 'pbkdf2'
})

// Shorthand / static constructor equivalents:
// const cbcCipher = EncryptionProviderFactory.aesCbc({ key: process.env.LEGACY_CIPHER_KEY, kid: 'legacy-v1', kdf: 'pbkdf2' })
// const cbcCipher = CWebCryptoAESCBCProvider.create({ key: process.env.LEGACY_CIPHER_KEY, kid: 'legacy-v1', kdf: 'pbkdf2' })

const envelope = await cbcCipher.encrypt('sensitive-data')
const decrypted = await cbcCipher.decrypt(envelope)
```

---

## 4. `CNodeCryptoEncryptionProvider` (Node.js Sync/Async)

Synchronous, zero-microtask AES-GCM encryption using native `node:crypto`. 100% binary-interoperable with `CWebCryptoEncryptionProvider`.

### Synchronous Server Route Example
```ts
import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

// Return type is inferred directly as CNodeCryptoEncryptionProvider (no cast required):
const nodeCipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.NODE_CRYPTO,
  key: process.env.SERVER_ENCRYPTION_KEY,
  kid: 'server-v1'
})

// Shorthand / static constructor equivalents:
// const nodeCipher = EncryptionProviderFactory.node({ key: process.env.SERVER_ENCRYPTION_KEY, kid: 'server-v1' })
// const nodeCipher = CNodeCryptoEncryptionProvider.create({ key: process.env.SERVER_ENCRYPTION_KEY, kid: 'server-v1' })

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  // Zero microtask delay (pass per-call IEncryptionContext options such as fields / baseAad / aad):
  const encrypted = nodeCipher.encryptSync(body, { fields: ['taxId'], baseAad: 'tenant:corp' })
  return encrypted
})
```

- **Strict IV & Tag Enforcement**: All AES-GCM decryption paths (`CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider`, `CRSAEncryptionProvider`, and `CECDHEncryptionProvider`) strictly enforce a 12-byte (96-bit) IV (`iv.byteLength === 12`) and a 16-byte (128-bit) GCM authentication tag, rejecting non-12-byte IVs and truncated tags (e.g. 12, 8, or 4 bytes).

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
