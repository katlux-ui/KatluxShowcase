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

### Basic Usage
```ts
import { CWebCryptoEncryptionProvider } from '@katlux/providers'

const cipher = new CWebCryptoEncryptionProvider({
  // In production, supply credentials dynamically via environment variables, KMS, or runtime config:
  key: process.env.DATA_KEY, // or useRuntimeConfig().public.dataEncryptionKey, or dynamic callback
  kid: 'tenant-v1',
  kdf: 'pbkdf2', // 'pbkdf2' or 'hkdf' for derivation (raw 256-bit keys bypass KDF; 'none' is decryption-only with allowInsecureKdf: true)
  kdfIterations: 310000
})

// Encrypt arbitrary object, array, or string:
const envelope = await cipher.encrypt({ ssn: '123-45-6789', salary: 150000 })

// Decrypt back to original structure:
const data = await cipher.decrypt(envelope)
```

> [!IMPORTANT]
> **Production Key Security**: Never hardcode secret passphrases or keys in frontend bundles or source code. Always source credentials dynamically from secure runtime environments (`process.env`), KMS key agreement, authenticated sessions, or interactive user prompts.

> [!WARNING]
> **Edge / Serverless Runtime PBKDF2 Limit (`kdfIterations`)**: `kdfIterations` defaults to `310,000` (OWASP recommendation for browser E2EE). Cloud/edge runtimes such as **Cloudflare Workers (`workerd`)** cap WebCrypto PBKDF2 at `100,000` iterations and fail with `NotSupportedError` on server-side derivation unless `kdfIterations: 100_000` is specified or `kdf: 'hkdf'` is used with high-entropy server secrets.

---

## 3. `CWebCryptoAESCBCProvider` (AES-CBC-256 + HMAC-SHA-256)

Combines AES-CBC-256 with HMAC-SHA-256 in a secure **Encrypt-then-MAC** construction for legacy environments.

```ts
import { CWebCryptoAESCBCProvider } from '@katlux/providers'

const cbcCipher = new CWebCryptoAESCBCProvider({
  key: process.env.LEGACY_CIPHER_KEY,
  kid: 'legacy-v1',
  kdf: 'pbkdf2'
})

const envelope = await cbcCipher.encrypt('sensitive-data')
const decrypted = await cbcCipher.decrypt(envelope)
```

---

## 4. `CNodeCryptoEncryptionProvider` (Node.js Sync/Async)

Synchronous, zero-microtask AES-GCM encryption using native `node:crypto`. 100% binary-interoperable with `CWebCryptoEncryptionProvider`.

### Synchronous Server Route Example
```ts
import { CNodeCryptoEncryptionProvider } from '@katlux/providers'

const nodeCipher = new CNodeCryptoEncryptionProvider({
  key: process.env.SERVER_ENCRYPTION_KEY,
  kid: 'server-v1',
  strict: true
})

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  // Zero microtask delay:
  const encrypted = nodeCipher.encryptSync(body, { recordId: 'REC-123', field: 'taxId' })
  return encrypted
})
```

- **Strict Tag Enforcement**: Strictly enforces a 16-byte (128-bit) GCM tag on all decryption operations, rejecting truncated tags (e.g. 12, 8, or 4 bytes).

---

## 5. Built-in Keyring & Multi-Key Rotation

Katlux cipher providers natively support multi-key keyrings for zero-downtime rotation.

```ts
const cipher = new CWebCryptoEncryptionProvider({
  keys: {
    'k2025': oldKey,
    'k2026': newKey
  },
  activeKid: 'k2026' // All outbound encryption uses k2026
})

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

```ts
const cipher = new CWebCryptoEncryptionProvider({
  key: myKey,
  baseAad: 'tenant:corp',
  aadFields: ['org_id', 'department_id'] // Binds sibling record fields into AAD
})

// Automatically binds: aad:tenant:corp|record:REC-42|field:salary|org_id:101|department_id:finance
const envelope = await cipher.encrypt(record, { recordId: 'REC-42' })
```

Transposition (moving the ciphertext to a different record or column) causes GCM tag verification to fail immediately.

## 8. Request Context AAD Binding (`bindRequestContextAad`)

Outer transport envelopes can optionally bind the HTTP request method and canonical normalized URL into AEAD AAD (`req:${method}:${normalizedUrl}`) to prevent replay attacks and cross-endpoint payload redirection:

```ts
const cipher = new CWebCryptoEncryptionProvider({
  key: myKey,
  bindRequestContextAad: true // default: false (opt-in)
})

// Outbound request bodies bind canonical URL and method:
const payload = await cipher.encrypt(data, {
  method: 'POST',
  url: '/api/transfers?b=2&a=1&_t=1730000000'
})
// Bound AAD: req:POST:/api/transfers?a=1&b=2 (_t stripped, query keys sorted)
```

> **Decoupling Rule**: Persistent entity and field-level ciphertext envelopes (`fields` / `valueEncryption`) bind entity identity (`record:<id>|field:<name>`), NOT transient transport methods or URLs. This ensures resources encrypted during `POST` remain seamlessly readable when fetched via `GET`.
