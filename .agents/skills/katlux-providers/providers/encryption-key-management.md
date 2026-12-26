# Katlux Encryption Architecture: Key Lifecycle, Wrapping & Derivation (`CKeyManager`)

> Part of the Katlux Cryptographic Architecture (`@katlux/providers`).
> See [encryption.md](encryption.md) for the master index.

---

## 1. Overview of `CKeyManager`

`CKeyManager` is a static cryptographic utility that manages key generation, tenant key wrapping, RFC 8785 canonical JSON serialization, ECDSA P-256 access grants, domain-separated key derivation, and master passphrase re-keying.

Under the hood, `CKeyManager` acts as a lightweight facade delegating to focused domain-specific submodules in `keyManager/`:
- `encodingUtils.ts`: `randomBytes`, `toBase64`, `fromBase64`, `resolveSalt`
- `symmetricKeys.ts`: `generateAESKey`, `exportAESKey`, `importAESKey`
- `asymmetricKeys.ts`: RSA/ECDH keypairs, JWK & PKCS#8/SPKI PEM import/export
- `keyWrapping.ts`: AES-KW, AES-GCM, RSA-OAEP wrap & ADEK/HMAC sharing
- `keyDerivation.ts`: PBKDF2 & HKDF-Expand pipelines, `deriveAuthAndEncryptionKeys`
- `keySignatures.ts`: ECDSA signing, fingerprints, blind index HMAC & grants
- `keyRekeying.ts`: Multi-user zero-knowledge keypair rekeying
- `keyPinning.ts`: TOFU key pinning & reset attestation protocol
- `blindIndexKeyring.ts`: Multi-KID blind index candidate resolution

---

## 2. Non-Extractable Tenant Keys & ADEK Wrapping

To prevent database-wide key exposure in multi-user SaaS architectures:
- An **Account Data Encryption Key (ADEK)** is generated for a tenant.
- The ADEK is wrapped for authorized users using their individual RSA-OAEP public keys.
- When an authorized user logs in, the ADEK is unwrapped as a **non-extractable** `CryptoKey` (`extractable: false`), preventing key exfiltration via browser memory or extensions.

### Workflow
```ts
import { CKeyManager } from '@katlux/providers'

// 1. Admin generates tenant account key (extractable: true when wrapping for users via wrapAccountKeyForUser;
//    use CKeyManager.generateAccountDataKey(256, false) for local non-extractable keys):
const adek = await CKeyManager.generateAccountDataKey(256, true)

// 2. Admin wraps ADEK for employee using employee's RSA public key:
const wrappedForAlice = await CKeyManager.wrapAccountKeyForUser(adek, alicePublicKey)

// 3. Alice unwraps ADEK in her session (non-extractable CryptoKey by default):
const aliceAdek = await CKeyManager.unwrapAccountKeyForUser(wrappedForAlice, alicePrivateKey)
```

### Zero-Leak Atomic Key Re-Wrapping (`rewrapAccountKeyForUser`)
When an existing user shares access with a colleague:
```ts
// Atomically decrypts ADEK and re-encrypts for Bob without exposing raw key bytes:
const wrappedForBob = await CKeyManager.rewrapAccountKeyForUser(
  wrappedForAlice,
  alicePrivateKey,
  bobPublicKey
)
```
- Immediate memory zeroization (`.fill(0)`) is guaranteed in `finally` blocks.

---

## 3. RFC 8785 Canonical JSON & Access Grants

### Deterministic JSON Canonicalization (`canonicalizeJson`)
Eliminates cross-platform formatting differences (whitespace, property order) to produce identical cryptographic hashes:
```ts
import { canonicalizeJson } from '@katlux/providers'

const canonical = canonicalizeJson({ b: 2, a: 1 })
// Guaranteed: '{"a":1,"b":2}'
```

### Digital Access Grants (`signGrant` / `verifyGrant`)
Protects against key-substitution attacks by embedding the granter's key fingerprint:
```ts
const grant = {
  grantId: 'grant-001',
  accountId: 'tenant-42',
  granteeUserId: 'user-bob',
  granterUserId: 'user-admin',
  wrappedKey: wrappedForBob,
  permissions: ['read:records'],
  expiresAt: Date.now() + 3600000
}

// 1. Granter signs the grant:
const signedGrant = await CKeyManager.signGrant(grant, adminPrivateKey, adminPublicKey)

// 2. Verifier checks signature and key fingerprint:
const isValid = await CKeyManager.verifyGrant(signedGrant, adminPublicKey, {
  checkExpiry: true
})
```

---

## 4. Domain-Separated Key Derivation (`deriveAuthAndEncryptionKeys`)

> [!WARNING]
> **Salt Encoding Pitfall (`CKeyManager.resolveSalt` on Unpadded 12-Byte / 24-Byte Base64 Salts)**:
> `resolveSalt(salt)` only auto-decodes Base64 string inputs if prefixed with `base64:` or ending in `=`. Unpadded 12-byte (16-char) or 24-byte (32-char) Base64 salts from external systems have no trailing `=` and are silently encoded as UTF-8 text instead of binary bytes. Always pass binary salts as `Uint8Array` (e.g. `CKeyManager.fromBase64(...)`) or `'base64:<encoded>'` strings. See [encryption-wire-format.md](encryption-wire-format.md).

Derives two cryptographically isolated keys from a single master passphrase and salt using a hardened two-stage PBKDF2 & HKDF-Expand pipeline:
1. **PBKDF2** stretches the low-entropy passphrase into a high-entropy intermediate master key.
2. **HKDF-Expand** derives two cryptographically isolated keys using context tags:
   - `authKey`: For authentication challenges (`katlux-auth-key-v1`).
   - `encryptionKey`: For AES-GCM data encryption (`katlux-encryption-key-v1`).

```ts
const derived = await CKeyManager.deriveAuthAndEncryptionKeys(passphrase, salt, {
  iterations: 600000,
  hash: 'SHA-256'
})

// Compromise of authKey reveals zero mathematical information about encryptionKey.
// Persist both derived.salt and derived.iterations for future re-derivation:
const { authKey, encryptionKey: dataKey, salt: derivedSalt, iterations } = derived

// Single-key PBKDF2 derivation also returns the resolved iterations count alongside salt:
const { key, salt: kdfSalt, iterations: kdfIterations } = await CKeyManager.deriveKey(passphrase, {
  kdf: 'pbkdf2'
})
```

> [!NOTE]
> **Persist `iterations` Alongside `salt`**: Both `CKeyManager.deriveAuthAndEncryptionKeys` (`IDomainDerivedKeys`) and `CKeyManager.deriveKey` (when `kdf: 'pbkdf2'`) return the resolved `iterations` count alongside `salt`. Always persist `{ salt, iterations }` together rather than relying on an implicit default—legacy `310,000`-iteration automatic fallback or migration is not supported.

> [!NOTE]
> **PBKDF2 Iteration Recommendations (No Hardcoded Edge Limit)**: `deriveKey`, `deriveAuthAndEncryptionKeys`, and `deriveBlindIndexHmacKey` all default to `600,000` PBKDF2 iterations (OWASP recommendation) and validate `[1,000, maxAllowedIterations (1,000,000)]` without silent clamping (throwing `ERR_INSUFFICIENT_KDF_ITERATIONS` below `1,000` or `ERR_EXCESSIVE_KDF_ITERATIONS` above `maxAllowedIterations`). `@katlux/providers` intentionally does **not** hardcode an edge/worker iteration limit:
> - **Default / AI Recommendation (when the developer does not specify environment requirements)**: Use `600,000` for browser E2EE and standard servers; when targeting constrained edge/serverless runtimes where WebCrypto `crypto.subtle` caps PBKDF2 at `100,000` iterations (such as Cloudflare Workers `workerd`), recommend `{ iterations: 100_000 }` / `{ kdfIterations: 100_000 }` (or `kdf: 'hkdf'` / a pre-imported `CryptoKey` for high-entropy server secrets).
> - **Custom Server / Serverless Environments**: Developers running their own servers or serverless environments with higher CPU/crypto budgets can keep `600,000` or configure any iteration count their environment supports.

---

## 5. Master Passphrase Re-Keying & Keypair Lifecycle (`rekeyUserKeypair`)

Zero-knowledge client-side user keypair re-keying pipeline that updates the user's master passphrase without changing their underlying RSA decryption or ECDSA signing keys.

```ts
// In production, passphrases must be obtained interactively from the user via secure password prompts
const result = await CKeyManager.rekeyUserKeypair({
  encryptedPrivateKey: userEncryptedRsaKey,
  encryptedSigningKey: userEncryptedEcdsaKey,
  currentPassphrase: userPromptCurrentPassword, // Prompted securely from user
  newPassphrase: userPromptNewPassword,         // Prompted securely from user
  currentSalt: oldSaltBase64,
  publicKeys: {
    encryption: rsaPublicKey,
    signing: ecdsaPublicKey
  }
})

// Returns re-encrypted private key envelopes, fresh salt, and newly derived keys:
const { encryptedPrivateKey, encryptedSigningKey, newSalt, newKeys } = result
```

### Security Guarantees:
- **Failure Atomicity**: Invalid current passphrase throws `ERR_INVALID_CURRENT_PASSPHRASE` before generating any new salt or keys.
- **Passphrase Identity Guard**: Disallows identical passphrase (`ERR_REKEY_SAME_PASSPHRASE`).
- **Cryptographic Self-Check**: Performs a transient test decrypt and verifies consistency against `publicKeys` before returning.
- **Persistence Contract**: The caller must persist `encryptedPrivateKey`, `encryptedSigningKey`, `newSalt`, and the server auth verifier within a single atomic transaction.
- **Key Pin Continuity**: Because the underlying public keys do not change, existing peers holding public key pins continue without interruption.

---

## 6. Batch Re-Encryption & Key Migration Orchestrator (`reencryptDataset`, `reencryptBatch`)

When rotating persistence data encryption keys (e.g. retiring `v1` in favor of `v2`) or rotating HMAC blind index keys, rows already in persistence retain old ciphertext envelopes and deprecated blind index tokens until rewritten.

`reencryptDataset` provides a storage-agnostic, memory-bounded batch migration orchestrator:

```ts
import { reencryptDataset } from '@katlux/providers'

const summary = await reencryptDataset({
  targetKid: 'v2',
  keyring: {
    v1: oldKey,
    v2: newKey
  },
  encryptedFields: ['ssn', 'salary', 'email'],
  tokenVersion: 'v2',
  blindIndex: {
    fields: ['email'],
    keyring: blindKeyring, // Automatically computes and updates email_bidx to active HMAC key!
    version: 'v2' // Explicit version required (or top-level tokenVersion); omitting throws ERR_REINDEX_TOKEN_VERSION_REQUIRED
  },
  batchSize: 100,
  versionField: 'updatedAt',
  maxRetries: 3,

  // 1. Adapter: fetch batch by cursor
  fetchBatch: async (cursor, limit) => {
    const records = await db.select().from(users)
      .where(cursor ? gt(users.id, cursor) : undefined)
      .limit(limit)
      .orderBy(users.id)
    return {
      rows: records,
      nextCursor: records.length === limit ? records[records.length - 1].id : undefined
    }
  },

  // 2. Adapter: update with optimistic concurrency verification
  updateRow: async (id, patch, expectedVersion) => {
    const result = await db.update(users)
      .set(patch)
      .where(and(eq(users.id, id), eq(users.updatedAt, expectedVersion)))
    return result.rowCount > 0 // returns false on concurrency conflict
  },

  // 3. Adapter: refetch single row on optimistic lock conflict
  refetchRow: async (id) => {
    return await db.select().from(users).where(eq(users.id, id)).first()
  },

  onProgress: (progress) => {
    console.log(`Progress: ${progress.migratedRows} migrated, ${progress.skippedRows} skipped`)
  }
})
```

### Key Capabilities:
- **Zero Database Coupling**: Pure callback adapters compatible with Drizzle, Kysely, Prisma, TypeORM, Mongo, or REST endpoints.
- **Selective Migration & Idempotency**: Automatically skips fields that are already on `targetKid` or unencrypted, resulting in 0 updates on already-migrated datasets.
- **Optimistic Concurrency Protection**: Verifies `expectedVersion` before updating. If a concurrent writer modifies the row, `refetchRow` pulls the latest version, re-applies re-encryption, and retries up to `maxRetries`.
- **Blind Index Synchronization**: Simultaneously generates fresh blind index tokens using `computeWriteBlindIndex` from the active HMAC key and updates `<field>_bidx`.
- **Bounded Memory & Resumability**: Cursor pagination guarantees flat memory footprint even over millions of rows. Supports `AbortSignal` for graceful pause and resume from `lastProcessedCursor`.
- **Dry-Run Mode (`dryRun: true`)**: Validates key availability, decodes headers, and simulates re-encryption without invoking `updateRow`.
- **Resilient Error Strategies (`onRowError` / `abortOnError`)**: `reencryptDataset` defaults `onRowError` to `'record'` so corrupted rows are logged and collected into `failedRows` / `failedRowIds` without halting batch processing (pass `abortOnError: true` or `onRowError: 'abort'` for fail-fast semantics; `reencryptBatch` defaults to `'abort'` unless `onRowError` or `abortOnError: false` is set).
- **Native Provider AAD Protocol Alignment & Mandatory Binding**: Automatically reconstructs Katlux provider field envelopes (`aad:<base>|record:<id>|ctx:<fields>|field:<name>`) using `getRowId` or standard primary key fallbacks (`id`, `_id`, `uuid`, `key`) with lexicographically sorted `aadFields`, allowing migration without manual `buildAad` callback glue. Legacy unbound envelopes (`aad: false` or omitted AAD) are rejected by default and may only be decrypted in non-strict mode when `allowUnboundAadFallback: true` is explicitly set; migrated envelopes are **always** re-encrypted with bound AAD (`aad: true`, `aadScheme: 'canonical-field-v1'` or `'explicit'`) — including unbound envelopes already on `targetKid` — rather than regenerating unbound envelopes. Keyring lookup, key-type validation (`ERR_INVALID_KEY_TYPE`), and KDF policy/floor enforcement are delegated directly to shared `EncryptionProvider` primitives.
- **Alpha Format Evolution Policy & Changelog Convention**: Katlux encryption formats are not frozen during `@alpha` and may evolve across alpha releases. Any release altering the envelope, KDF defaults, AAD scheme, or blind-index token format is flagged with `[Encryption Format]` in `CHANGELOG.md`, retains self-describing envelope and index metadata (`alg`, `kid`, `kdf`, `iter`, `salt`, `aad`, `aadScheme`, `*_bidx_version`, `*_bidx_scheme`), and ships with a tested `reencryptDataset` / `reencryptBatch` migration path.
- **Blind Index & Trigram Synchronization**: Simultaneously generates fresh blind index tokens (`computeWriteBlindIndex`) and trigram substring search token arrays (`trigramFields?: string[]`, `<field>_trigrams`) from the active HMAC key in `blindIndexKeyring`.
- **Standard PBKDF2 / HKDF Derivation for Passphrases**: When string passphrases are provided in the keyring, keys are derived using PBKDF2 (`600,000` iterations by default with cryptographic salt) matching provider standards, and newly re-encrypted envelopes retain valid KDF metadata (`kdf: 'pbkdf2'`, `iter: 600000`, `salt`). Legacy unsalted envelopes (`kdf: 'none'`) are smoothly decrypted (in non-strict mode or with `allowInsecureKdf: true`) and upgraded.
- **KDF DoS & Iteration Guards**: Enforces `maxAllowedIterations` (default `1,000,000` ceiling, throwing `ERR_EXCESSIVE_KDF_ITERATIONS` above it) and `MIN_PBKDF2_ITERATIONS` (`1,000` floor, throwing `ERR_INSUFFICIENT_KDF_ITERATIONS` below it) to prevent iteration amplification and downgrade attacks from modified envelopes.
- **Flexible Salt Strategies**: Automatically shares salt across batches for high-throughput caching efficiency, or generates unique cryptographic salts per record when `perRowSalt: true` is configured.

