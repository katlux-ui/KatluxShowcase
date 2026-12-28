# Katlux Encryption Architecture: Threat Model, Boundaries & Contracts

> Part of the Katlux Cryptographic Architecture (`@katlux/providers`).
> See [encryption.md](encryption.md) for the master index.

---

## 1. E2EE Architecture & Threat Model Boundary

- **Primary Objective**: Provide robust **End-to-End Encryption (E2EE)** to prevent catastrophic server-side data leaks (database dumps, cloud infrastructure compromises, rogue backend admin access). In multi-tenant, multi-user SaaS architectures, all GDPR-protected and sensitive data is stored and relayed exclusively as ciphertext envelopes (`__encrypted: true`).
- **Multi-User Role-Based Key Sharing**: Users with appropriate roles (defined in database permissions) can encrypt and decrypt shared tenant data. Roles may contain symmetric keys or wrapped/encrypted keys. Keys may exist in memory or be wrapped for secure transport across the network to client sessions.
- **Asymmetric Sender Authenticity Boundary**: Hybrid asymmetric ciphers (`CRSAEncryptionProvider`, `CECDHEncryptionProvider`) provide **recipient confidentiality** (only the holder of the recipient private key can decrypt), but do **not** provide sender authenticity on their own—anyone possessing the recipient public key can encrypt envelopes. In multi-user multi-tenant architectures where write authenticity must be strictly enforced, pair asymmetric encryption with ECDSA sender signatures (`senderSigningPrivateKey` / `senderVerifyPublicKey` — which fail closed by default whenever `senderVerifyPublicKey` is configured, binding AAD, recipient, and freshness) or symmetric tenant role keys (`AES-GCM`).
- **Edge & Stateless Isolate Runtimes (Cloudflare Workers `workerd`) — Zero-Knowledge E2EE vs. Server-Managed Boundary**:
  - **True Zero-Knowledge E2EE on the Edge (Primary Goal)**: The Cloudflare Worker / edge function holds **zero Data Encryption Keys (DEKs) and zero blind-index `hmacKey`s**, with `decryptOnSSR: false` (default). All AEAD sealing/unsealing and `rewriteEncryptedFilters` blind-index/trigram hashing execute exclusively in the client browser via client-held keys (`CKeyManager.unwrapAccountKeyForUser` or passphrase/passkey-derived KEKs). The Worker only authenticates requests and stores/queries opaque `__encrypted: true` envelopes and `*_bidx`/`*_trigrams` tokens — guaranteeing zero plaintext leakage even if Worker memory, secrets, or databases are compromised, consuming zero Worker CPU budget on KDFs, and avoiding multi-isolate key drift.
  - **Server-Managed / Edge-Assisted Encryption (Non-Zero-Knowledge)**: Provisioning DEKs or `hmacKey` in Cloudflare Secrets (`wrangler secret put` / `event.context.cloudflare.env`) shifts the trust boundary to a trusted server (not zero-knowledge E2EE). Whenever executing any cryptographic operation on V8 edge isolates: (1) **never** invoke `crypto.getRandomValues()`, `CKeyManager.generate*`, `fetch()`, or timers at global module scope (`Disallowed operation called within global scope`) — resolve keys and run ciphers lazily inside request handlers; (2) **fail closed** if a required secret binding is missing rather than generating random in-memory fallback keys across independent stateless isolates; and (3) use Web Crypto providers (`CWebCryptoEncryptionProvider`) rather than Node-only `CNodeCryptoEncryptionProvider`.
- **Explicit Non-Goals (Client Endpoint Security & Web-Origin JS Integrity)**: The encryption system does **not** protect against client-side compromise (OS-level trojans, hardware keyloggers, screen grabbers, or malicious browser extensions) or a compromised server/CDN serving tampered web-origin JavaScript bundles. Once data is legitimately decrypted in client DOM/memory for the authorized user to view, local endpoint security is the user's/device owner's responsibility; mitigate browser bundle tampering with strict CSP, Subresource Integrity (SRI), audited deployments, or native clients where host-compromise resistance is required.

---

## 2. Envelope Contract (`IEncryptedPayload`)

All Katlux encrypted payloads conform to a standardized envelope format:

```ts
export interface IEncryptedPayload {
  __encrypted: true
  ciphertext: string      // Base64 ciphertext (always present)
  alg: string             // 'AES-GCM' | 'AES-CBC-256+HMAC-SHA-256' | 'RSA-OAEP-4096+AES-GCM-256' | 'ECDH-P-256+AES-GCM-256'
  kid?: string            // Key identifier / version for key rotation tracking
  iv?: string             // Base64 IV
  salt?: string           // Base64 KDF salt (required for PBKDF2 / HKDF; saltless envelopes throw ERR_MISSING_KDF_SALT)
  kdf?: string            // 'PBKDF2' | 'HKDF'
  iter?: number           // PBKDF2 iteration count (default: 600,000; enforced [1,000, maxAllowedIterations (1,000,000)] without clamping)
  tag?: string            // Explicit HMAC tag (AES-CBC)
  wrappedKey?: string     // Base64 RSA-wrapped AES key (RSA hybrid)
  sharedKey?: boolean     // Shared DEK marker for field-level encryption
  epk?: JsonWebKey        // Ephemeral public key (ECDH)
  aad?: boolean           // True if AEAD additionalData was bound during encryption
  aadScheme?: TAadScheme | (string & {}) // AAD construction scheme ('canonical-field-v1' | 'request-context-v1' | 'explicit')
  signature?: string      // Optional Base64 ECDSA sender signature over canonical envelope + AAD + recipient + freshness
  recipient?: string      // Intended recipient identifier or public-key fingerprint bound into signature
  signedAt?: number       // Epoch ms timestamp when sender signature was created
  signatureExpiresAt?: number // Optional epoch ms expiration timestamp for sender signature
  sigNonce?: string       // Random Base64 freshness nonce bound into sender signature
}
```

> [!NOTE]
> **Alpha Format Evolution & Migration Policy**: During `@alpha`, the encrypted envelope, KDF defaults, AAD binding scheme, and blind-index token formats are not frozen and may evolve across releases. Releases that alter the encrypted format are tagged `[Encryption Format]` in `CHANGELOG.md`, retain self-describing envelope/index metadata (`alg`, `kid`, `kdf`, `iter`, `salt`, `aad`, `aadScheme`, `*_bidx_version`, `*_bidx_scheme`), and provide a tested migration path via `reencryptDataset` / `reencryptBatch` (see [encryption-key-management.md](encryption-key-management.md)).

### Polymorphic Verification
```ts
import { isEncrypted, AEncryptionProvider } from '@katlux/providers'

// Fast runtime envelope check:
if (isEncrypted(data)) {
  // Safe to route to decrypt()
}
```

---

## 3. Provider Options (`IProviderEncryptionOptions`)

```ts
export interface IProviderEncryptionOptions {
  enabled?: boolean           // Master toggle (default: false)
  key?: TKeyProvider          // Single key or key provider (legacy/simple mode)
  keys?: Record<string, TKeyProvider | IKeyPair> // Built-in Keyring dictionary mapping kid to keys
  activeKid?: string          // Active key identifier from keys to use for outbound encryption
  kid?: string                // Key identifier / version (e.g. 'v1', 'tenant-a-key-2026')
  aad?: string | Uint8Array | ArrayBuffer | ((record: Record<string, unknown>, field: string) => string | Uint8Array | ArrayBuffer) // Per-operation AEAD Additional Data or dynamic callback (not a cipher constructor option)
  aadFields?: string[]        // Per-operation sibling record fields to deterministically bind into AAD (e.g. ['contact_id', 'version']; not a cipher constructor option)
  baseAad?: string            // Per-operation optional base prefix for AAD context binding (not a cipher constructor option)
  bindRequestContextAad?: boolean // default: false. Opt-in request context binding (req:${method}:${normalizedUrl}) into outer transport AEAD AAD
  decryptOnSSR?: boolean      // default: false. Prevents SSR decryption unless explicitly enabled with server secrets
  fields?: string[]           // Field-level encryption: only encrypt listed fields
  strict?: boolean            // Enforces strict decryption: unencrypted plaintext in `fields` triggers injection violation; defaults allowedAlgorithms to ['AES-GCM']
  allowedAlgorithms?: string[] // Whitelist of permitted cipher algorithms (e.g. ['AES-GCM'])
  allowedKids?: string[]      // Whitelist of permitted Key Identifiers (kid); defaults to Object.keys(keys)
  onDecryptError?: ((info: IDecryptErrorInfo) => unknown) | boolean | string // Per-field error hook, safe fallback marker, or true for '[⚠ Decryption Error]'
  searchIndex?: boolean       // Enables HMAC-SHA256 blind index and trigram search index on encrypted fields
  decryptedCache?: boolean    // default: false. Enables in-memory decrypted row cache for local filtering without blind index
  preEncrypted?: boolean      // Set to true if API endpoints return pre-encrypted ciphertext envelopes; enables in-memory index decryption
  hmacKey?: TKeyProvider      // Dedicated cryptographically random 256-bit HMAC key required when searchIndex is enabled (ERR_BIDX_MISSING_HMAC_KEY if omitted; ERR_BIDX_KEY_REUSE_FORBIDDEN if identical to encryption key; never use a human passphrase due to static salt 'katlux-blind-index-salt-v1')
  rangeBuckets?: Record<string, TRangeBucketConfig> // Deterministic shadow-bucket range index config
  allowSensitiveBucket?: boolean // Explicit opt-in required for rangeBuckets on high-sensitivity PII fields
  rangeBucketPolicy?: IRangeBucketPolicyOverride // Schema/configuration-driven explicit classification (requireClassification default: true), minimum width, bucket count, date granularity, and language-independent fieldPolicies
  algorithm?: TProviderEncryptionAlgorithm // strict type-safe algorithm (EEncryptionAlgorithm enum or canonical string literal; default: EEncryptionAlgorithm.AES_GCM)
  customProvider?: IEncryptionProvider  // Custom cipher adapter (e.g. CRSA, CECDH, AES-CBC)
  kdf?: 'none' | 'pbkdf2' | 'hkdf'  // Key derivation strategy for string keys (raw 32-byte DEKs and CryptoKeys bypass KDF automatically):
                              // - 'pbkdf2': Reserve for user-passphrase KEK derivation (CKeyManager.deriveAuthAndEncryptionKeys), not direct row/datatable encryption
                              // - 'hkdf': For high-entropy IKM / subkey derivation (warns if used with string passwords)
                              // - 'none': Decryption-only legacy opt-in (raw 32-byte keys, Buffers, and CryptoKeys bypass KDF without setting kdf: 'none')
  kdfIterations?: number      // PBKDF2 rounds (default: 600,000 per OWASP, enforced [1,000, maxAllowedIterations (1,000,000)] — throws ERR_INSUFFICIENT_KDF_ITERATIONS / ERR_EXCESSIVE_KDF_ITERATIONS; also forwarded to CSearchIndex)
  maxSaltDerivations?: number // Batch PBKDF2 salt-derivation DoS cap (DEFAULT_MAX_SALT_DERIVATIONS = 5 in strict: true, 20 in non-strict -> ERR_KDF_SALT_LIMIT_EXCEEDED)
  kdfHash?: 'SHA-256' | 'SHA-512' // KDF hash algorithm
  kdfSalt?: string | Uint8Array | ArrayBuffer // Optional static salt (random salt in envelope if omitted)
  publicKey?: CryptoKey       // Optional public key for asymmetric encryption
  privateKey?: CryptoKey      // Optional private key for asymmetric decryption
  recipientPublicKey?: CryptoKey // Recipient public key for hybrid encryption
  recipientPrivateKey?: CryptoKey // Recipient private key for hybrid decryption
  curve?: 'P-256' | 'P-384' | 'P-521' // Curve for ECDH providers
  info?: string               // Optional context/info string for HKDF
  pinningStore?: IKeyPinningStore // Key-pinning store for TOFU verification (required when pinning options are set; throws ERR_KEY_PINNING_STORE_MISSING otherwise)
  pinEntityId?: string        // Explicit peer/entity ID required for recipient key pinning (never defaults to kid or 'default')
  senderPinEntityId?: string  // Optional dedicated entity ID for pinning senderVerifyPublicKey on decrypt (falls back to pinEntityId; fails closed with ERR_SENDER_SIGNATURE_KEY_MISSING if senderVerifyPublicKey is missing)
  pinningOptions?: Partial<Omit<IVerifyAndPinOptions, 'store'>> & { store?: IKeyPinningStore } // Attestation & pin-change options
  senderSigningPrivateKey?: CryptoKey // ECDSA private key for signing outbound RSA/ECDH envelopes
  senderVerifyPublicKey?: CryptoKey   // ECDSA public key for verifying inbound RSA/ECDH envelopes (automatically enforces signatures by default)
  requireSenderSignature?: boolean    // Rejects unsigned/stripped envelopes (defaults to true when senderVerifyPublicKey is set; cannot be disabled in strict mode)
  recipientId?: string        // Explicit recipient identifier bound into sender signature (defaults to recipient public-key fingerprint)
  signatureTtlMs?: number     // Optional TTL (ms) stamped as signatureExpiresAt on outbound signed envelopes
  maxSignatureAgeMs?: number  // Optional max age (ms) enforced on inbound signed envelopes
  signatureClockSkewMs?: number // Clock skew tolerance (ms) for signature freshness (default: 300,000)
  signatureNow?: number       // Optional reference epoch timestamp (ms) for signature freshness checks
}
```

> [!NOTE]
> **Cipher Constructors vs. `DataProvider` / Per-Call Options**: `IProviderEncryptionOptions` is used by `DataProvider` and `RequestProvider`, which forward operation options (`baseAad`, `aadFields`, `aad`, `fields`, `strict`, `bindRequestContextAad`, `onDecryptError`) per call via `IEncryptionContext`. Cipher constructors (`new CWebCryptoEncryptionProvider()`, `new CNodeCryptoEncryptionProvider()`, etc.) and `EncryptionProviderFactory.create()` only consume `IBaseEncryptionProviderOptions` (`key`/`keys`, `kid`, `activeKid`, `hmacKey`, `kdf`, `kdfIterations`, `maxAllowedIterations`, etc.) — pass `baseAad`, `aadFields`, and `aad` per call to `encrypt()` / `decrypt()`, or `recordId` / `fieldName` / `baseAad` / `aadFields` to `encryptField()` / `decryptField()`.

> [!NOTE]
> **PBKDF2 Iteration Recommendations (`kdfIterations`, No Hardcoded Edge Limit)**: `600,000` is the recommended default for browser E2EE and standard servers, and `@katlux/providers` intentionally does not hardcode a lower edge cap. When the developer does not specify custom environment requirements and targets constrained edge/serverless runtimes (such as Cloudflare Workers `workerd`, which caps WebCrypto PBKDF2 at `100,000` iterations), recommend `kdf: 'hkdf'` / pre-imported `CryptoKey` instances (for high-entropy server secrets) or `kdfIterations: 100_000` (respected even when `kdf` is omitted) for passphrase derivation; developers whose own server or serverless environment supports higher counts can configure any supported value.

---

## 4. Factory & Base Provider Creation

```ts
import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

// Type-safe factory enforces strict canonical algorithm allow-list matching (fail-closed on unrecognized/non-canonical strings)
// and automatically infers the concrete provider class.
// Use a raw 32-byte binary DEK (Uint8Array / Buffer) or unwrapped CryptoKey ADEK for row/record encryption:
const cipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_GCM,
  key: Buffer.from(process.env.DATA_KEY_BASE64!, 'base64'),
  kid: 'v1'
})
```

> [!NOTE]
> **Strict Algorithm Allow-List Dispatch**: `EncryptionProviderFactory.create()` and `createEncryptionProvider()` normalize case/whitespace and match `options.algorithm` strictly against explicit canonical allow-lists derived from `TProviderEncryptionAlgorithm` (`TAesGcmAlgorithm`, `TAesCbcAlgorithm`, `TNodeCryptoAlgorithm`, `TRSAAlgorithm`, `TECDHAlgorithm`). Unrecognized or non-canonical hybrid/asymmetric strings (such as `'ECDH-ES+AES-GCM'`, `'ECDH-P256+AES-GCM'`, `'RSA+AES-GCM'`, or `'X25519+AES-GCM'`) fail closed with `[createEncryptionProvider] Unsupported algorithm` rather than falling back to symmetric AES-GCM/AES-CBC providers.

---

## 5. Security Lifecycle & Memory Hygiene

- **Memory Zeroization**: Intermediate plaintext byte buffers (`Uint8Array`, `Buffer`) are immediately zeroed in memory via `.fill(0)` within `finally` blocks.
- **Session Cleanup (`clearKeys()` / `dispose()`)**: Calling `clearKeys()` or `dispose()` on any provider clears in-memory CryptoKeys, zeroes cached key buffers, and invalidates derived key caches upon user logout.
- **KDF Policy, Salt-Derivation DoS Budget & Cache Isolation**: `PBKDF2`/`HKDF` envelopes without a valid non-empty salt are rejected with `ERR_MISSING_KDF_SALT`, PBKDF2 iteration counts outside `[1,000, maxAllowedIterations]` throw `ERR_INSUFFICIENT_KDF_ITERATIONS` or `ERR_EXCESSIVE_KDF_ITERATIONS` without silent clamping, and inbound decryption caches are strictly isolated from outbound encryption caches to prevent iteration downgrade or cache poisoning. Batch decryption also enforces a PBKDF2 distinct-salt DoS cap (`DEFAULT_MAX_SALT_DERIVATIONS = 5` in `strict: true` mode, `20` in non-strict mode, configurable via `maxSaltDerivations`), throwing `ERR_KDF_SALT_LIMIT_EXCEEDED` when exceeded. Because passing a passphrase with `kdf: 'pbkdf2'` directly to row encryption generates a distinct random 16-byte salt per provider instance (browser sessions, serverless cold starts, or `perRowSalt: true` migrations), always use raw 32-byte binary DEKs (`Uint8Array`/`Buffer`) or unwrapped non-extractable `CryptoKey` ADEKs for row/datatable encryption and reserve PBKDF2 for user-passphrase KEK derivation (`CKeyManager.deriveAuthAndEncryptionKeys`).
- **High-Entropy 256-Bit `hmacKey` Requirement**: Deterministic blind-index string derivation uses a constant domain salt (`katlux-blind-index-salt-v1`). Always provision `hmacKey` as a cryptographically random 256-bit secret (32-byte `Uint8Array`/`Buffer`, high-entropy random secret, or pre-imported HMAC `CryptoKey`) — never a human-chosen passphrase, which would be vulnerable to offline dictionary attacks if a database dump leaks.
- **AES-GCM 96-Bit Random IV Rotation Bound (NIST SP 800-38D)**: Rotate symmetric AES-GCM DEKs via keyrings (`keys` / `activeKid`) and `reencryptDataset` well before $2^{32}$ (~4.29 billion) field encryptions per key.
- **SSR Confidentiality Guard**: With `decryptOnSSR: false` (default zero-trust setting), sensitive payloads remain as encrypted envelopes in server memory and HTML hydration strings.

---

## 6. Blind Indexing Trust Models & Cryptographic Threat Analysis

### Architectural Trust Models
1. **End-to-End Zero-Plaintext (Client-Side Query Rewriting)**:
   - The client holds the dedicated HMAC search key (`hmacKey`).
   - The client computes HMAC blind index tokens locally using `rewriteEncryptedFilters` before query transmission.
   - The client transmits **only** opaque HMAC token hashes (`name_bidx = <hash>`) over the wire. The server queries encrypted index columns and never observes plaintext search terms.
   - **Multi-User Client-Held `hmacKey` Oracle Boundary**: Because every authorized tenant user's browser session holds or can invoke `hmacKey` to compute search tokens, each authorized session functions as an **HMAC query oracle**:
     - *Insider Enumeration Risk*: A malicious or compromised authorized tenant user who also obtains read access to ciphertext rows, companion `*_bidx`/`*_trigrams` columns, or API query endpoints can use their session's `hmacKey` oracle to test candidate plaintexts across other rows sharing that tenant `hmacKey`.
     - *XSS Oracle on Non-Extractable `CryptoKey`s*: Importing `hmacKey` and DEKs with `extractable: false` prevents raw key export from DevTools, but an active XSS payload in the same web origin can still invoke `crypto.subtle.sign` / `rewriteEncryptedFilters` as a live HMAC oracle (and decrypt authorized records) for the duration of the active session.
     - *Web-Origin JS Trust Boundary*: Browser-based E2EE assumes the integrity of the served JavaScript bundle (compromised CDN/origin JS can intercept keys or plaintext before encryption; pair with strict CSP, SRI, and audited releases, or native clients when host-compromise resistance is required).
2. **Server-Side Blind Indexing (Protected Persistence)**:
   - The client transmits the search string to the server over HTTPS.
   - The server computes HMAC blind index tokens in memory and filters encrypted rows without decrypting records or persisting plaintext.
   - *Boundary Note*: Because search terms travel over HTTP in this model, it protects database persistence at rest but does **not** constitute "zero plaintext over HTTP".

### Controlled Information Leakage & The 4 Opt-In Feature Toggles
In enterprise cryptography, Searchable Symmetric Encryption (SSE) always introduces controlled information leakage. To ensure zero accidental exposure, Katlux treats all searchable encryption capabilities as **opt-in dials**:

1. **`blindIndex` (`_bidx`)**: Enables exact match (`==`, `!=`, `in`, `nin`). Leaks frequency distribution. **Strictly prohibited on low-cardinality columns** (status, gender, boolean, small enums).
2. **`trigrams` (`_trigrams`)**: Enables substring search (`contains`, `like`) $\ge 3$ characters. Leaks approximate term length and character overlap patterns. Disabled by default.
3. **`rangeBuckets` (`_bucket`)**: Enables range queries (`<`, `<=`, `>`, `>=`, `between`) and coarse sorting via a **Deterministic Shadow-Bucket Range Index** (NOT IND-CPA / NOT zero-leakage). Reveals value frequency distributions, bucket order relations, and empirical distribution profiles. Fails closed with `ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD` unless every range-bucketed field declares an explicit `sensitivity` (`'standard'` as a conscious choice for non-sensitive columns, or `'financial' | 'identifier' | 'creditScore' | 'age' | 'sensitiveDate'`) via config or `rangeBucketPolicy.fieldPolicies` (temporary migration opt-out: `rangeBucketPolicy: { requireClassification: false }`). Sensitive classes (and English keyword defense-in-depth escalations) throw `ERR_RANGE_BUCKET_SENSITIVE_FIELD` by default unless `allowSensitiveBucket: true` is passed, and `RANGE_BUCKET_POLICY` enforces per-class minimum floors (`10,000` financial, `1,000,000` identifier, `100` creditScore, `10` age, `'year'`/`'quarter'` sensitive dates; `DEFAULT_MIN_BUCKET_STEP = 100` for `'standard'`). Open-ended queries without `knownBuckets` require domain bounds (`min`/`max`, `minDate`/`maxDate`) or throw `ERR_BUCKET_RANGE_UNBOUNDED`.
4. **`decryptedCache`**: Client-side in-memory cache for fast paging. Leaks decrypted plaintext to browser RAM until page unmount. Disabled by default.

### Client-Side Lazy Decryption Lifecycle (Zero-Bulk Plaintext in Memory)
- In `CFlatClientDataProvider` and `CTreeClientDataProvider`, the entire dataset (`allData`) **remains 100% encrypted in RAM**.
- Client filtering evaluates against ciphertext HMAC tokens and bucket tags in `CSearchIndex`.
- Only the visible page slice (e.g., 20 or 25 rows) is decrypted on the fly in `loadPageData()`.
- Coarse bucket or trigram false-positive candidates are pruned via `verifyDecryptedRows()` before render.
- Navigating away allows previous page rows to be garbage-collected immediately when `decryptedCache: false`.

### Cryptographic Leakage Disclosures & Threat Model
- **Deterministic Equality Tokens (`==`, `in`)**:
  - Deterministic HMAC digests preserve 1-to-1 equivalence (`HMAC(x) === HMAC(x)`). Any observer with read access to the encrypted database or query stream can observe token equality and compute exact frequency distributions.
  - **Frequency Analysis & Dictionary Recovery on Low-Cardinality Fields**:
    - For low-entropy columns with small sets of possible values (e.g. `gender` [M/F/O], `status` ['active', 'inactive'], `country`, boolean flags), an attacker does **not** need the HMAC secret key.
    - By comparing the relative frequencies of distinct token hashes against known real-world demographic or business distributions (e.g. 51% female vs 49% male, or 92% active vs 8% inactive), the attacker can map HMAC tokens back to plaintext with high confidence.
    - **CRITICAL PROHIBITION**: Never use blind indexing on low-cardinality, enum, boolean, or predictable dictionary fields.
- **Trigram Tokens (Substring Search) & Auxiliary-Dataset Graph Reconstruction**:
  - Substring matching via per-row `_trigrams` arrays leaks approximate term lengths and character co-occurrence graphs (trigram overlap and adjacency structure across rows).
  - Even **without** `hmacKey`, an attacker holding a leaked database dump can statistically align per-row trigram co-occurrence graphs against auxiliary population datasets (e.g., public employee, customer, or voter directories) to reconstruct plaintext values or re-identify individuals.
  - **CRITICAL GDPR ARTICLE 9 PROHIBITION**: **Never enable `trigramFields` or `rangeBuckets` on GDPR Article 9 special-category data** (medical/health records, biometric or genetic data, political opinions, religious or philosophical beliefs, trade-union membership, sexual orientation, or criminal/offence records). Store Art. 9 attributes strictly as pure unindexed **AES-256-GCM** envelope ciphertext.
  - UI client queries must enforce a minimum query threshold (≥ 3 characters) to avoid generating trivial or overly broad candidate sets.
- **Deterministic Shadow-Bucket Range Index (Range Query Leakage)**:
  - Deterministic bucket tokens (`2026-Q1`, `50000-74999`) are stored alongside ciphertext. They do **not** provide zero-leakage guarantees: any observer with database read access learns bucket membership frequencies, relative order relations between records in different buckets, and distribution profiles (equivalent to coarse Order-Preserving Encryption / known SSE inference attacks).
  - **Fail-Closed Classification, Universal Safe Defaults, Schema-Driven Policy & Defense-in-Depth**: `RANGE_BUCKET_POLICY` enforces `requireClassification: true` by default — every range-bucketed field must declare explicit `sensitivity: 'standard'` or a sensitive class via `config.sensitivity`, `options.sensitivity`, or `rangeBucketPolicy.fieldPolicies`, otherwise validation fails closed with `ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD` regardless of field language (e.g. `tckn`, `maas`, `dogum_tarihi`). Temporary legacy migration opt-out is available via `rangeBucketPolicy: { requireClassification: false }` (warns while keeping all floors and heuristics active). Universal language-independent defaults apply across all fields: `DEFAULT_MIN_BUCKET_STEP = 100` (cannot be weakened by `minStep`), `DEFAULT_MAX_BUCKET_COUNT = 200` on bounded numeric domains, open-ended stepped observed domains (enforced at index and query resolution time unless `allowNarrowStep: true`), and tier lists, finite numeric tier thresholds (`ERR_BUCKET_INVALID_THRESHOLDS` on `NaN`/`Infinity`), and `DEFAULT_ALLOWED_DATE_GRANULARITIES = ['year', 'quarter', 'month']` (rejecting day-precision exact-value buckets and `'week'` unless `allowNarrowGranularity: true` is opted in on that field). Sensitive fields declared via schema `sensitivity` / `rangeBucketPolicy.fieldPolicies` or escalated via token-aware defense-in-depth (`salary`, `base_salary`, `age`, `birthDate`, `birthday`, `dob`, `creditScore`, `income`, `ssn`, etc. — never downgraded by `'standard'`) throw `ERR_RANGE_BUCKET_SENSITIVE_FIELD` unless `allowSensitiveBucket: true` is passed and enforce per-class minimum floors (`10,000` financial, `1,000,000` identifier, `100` creditScore, `10` age, `'year'`/`'quarter'` sensitive dates), throwing `ERR_BUCKET_STEP_TOO_NARROW` when violated.
  - **Sound-or-Throw Open-Ended Ranges**: Open-ended stepped/date queries without `knownBuckets` require explicit domain bounds (`min`/`max`, `minDate`/`maxDate`) or throw `ERR_BUCKET_RANGE_UNBOUNDED` instead of silently truncating.
- **Entropy Separation & Scope Recommendations**:
  - **Safe & Recommended**: High-entropy, unguessable or high-cardinality unique identifiers with dedicated, domain-isolated HMAC keys (`email`, random `uuid`, cryptographic API/account tokens).
  - **Actively Discouraged / Unsafe**: Low-entropy enum fields, statuses, boolean flags, small categorical datasets, common dictionary words, and **structured/bounded identifiers** such as **national IDs, document numbers, SSNs, tax IDs, and phone numbers**, whose predictable formatting (area codes, birth-date/region/checksum digits) makes deterministic blind-index tokens vulnerable to offline enumeration/dictionary attacks if an index key or oracle is exposed.

---

## 7. Field Suitability Matrix ("Hangi Alanlar İçin?")

| Storage / Query Strategy | Suitable Fields / Data Types | Required Entropy | Supported Query Capabilities | Information Leakage & Cryptographic Tradeoffs | Recommended Best Practice |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Plaintext / Unencrypted** | Public IDs, system timestamps, foreign keys, non-sensitive categories (e.g. `id`, `created_at`, `status`, `role`) | Public / Any | Full SQL & AST query expressions (`=`, `!=`, `<`, `>`, `LIKE`, `IN`, Sorting, Grouping) | Zero confidentiality. Visible to storage admins, database dumps, and query logs. | **Use for operational metadata & relations**. Do not encrypt fields required for high-throughput relational joins or non-sensitive filters. |
| **Standard AES-256-GCM Envelope Encryption** | Highly sensitive PII, passwords, private keys, medical notes, credit card CVVs, national IDs / document numbers / SSNs / tax IDs, phone numbers, rich text payloads | High or Low | None (direct ciphertext storage only; decrypted in client memory or authorized application layer) | Zero index leakage. Randomized IV/nonce ensures identical plaintexts yield completely different ciphertexts. Immune to frequency analysis and enumeration. | **Gold standard for confidential data**. Use whenever fields do not require server-side filtering, searching, or indexing. |
| **Blind Index Equality Token (HMAC-SHA256)** | High-entropy, unguessable identifiers: `email`, random `uuid`, `external_token_id` | **High Entropy Only** | Exact match (`==`, `!=`, `IN`, `NOT IN`) via B-Tree index on `*_bidx` column | Deterministic token preserves equality and frequency distributions. Duplicates and recurring values are observable. | **Use strictly for exact lookups of high-entropy identifiers**. Always use a dedicated HMAC key separated from the DEK. Never apply to low-cardinality fields or structured/bounded IDs (national IDs, document numbers, SSNs, tax IDs, phone numbers) due to offline enumeration risk. |
| **Trigram Substring Search** | Long, high-entropy non-Art. 9 textual strings requiring substring/contains queries: `full_name`, `address_line`, `company_name` | **High to Medium Entropy (No Art. 9)** | Substring / Contains search via GIN inverted index (`@>` array containment) on `*_trigrams` | Leaks approximate string length and character co-occurrence graphs, enabling statistical reconstruction against auxiliary population datasets (e.g. employee or voter directories) from a leaked dump without `hmacKey`. | **Prohibited on GDPR Art. 9 special-category data** (use pure unindexed `AES-256-GCM`). Enforce 3+ character minimum query length in client UI and never apply to small discrete enums. |
| **Deterministic Shadow-Bucket Range Index** | Coarse non-sensitive dates (`created_at` by year/quarter), non-PII quantities, or compliance-approved broad bands | Low to Medium (No Art. 9) | Range queries (`>`, `<`, `>=`, `<=`, `BETWEEN`) on discretized bucket tokens | **Not IND-CPA / not zero-leakage.** Reveals value frequency distributions, bucket order relations, and distribution profiles across buckets. | **Prohibited on GDPR Art. 9 special-category data** and blocked by default on sensitive PII (`ERR_RANGE_BUCKET_SENSITIVE_FIELD` on `salary`, `age`, `birthDate`, `dob`, `creditScore`, `ssn`). Leave sensitive PII unindexed (`AES-256-GCM`) or require `allowSensitiveBucket: true` + per-class floors; supply `knownBuckets` or domain bounds (`ERR_BUCKET_RANGE_UNBOUNDED`). |

---

## 8. GDPR Compliance Posture Mapping (Art. 32, Art. 34(3)(a), Art. 17)

| Katlux Storage Mode | GDPR Art. 32 (Security of Processing) | GDPR Art. 34(3)(a) (Breach Notification Safe Harbor) | GDPR Art. 17 (Right to Erasure & Immutable Backups) |
| :--- | :--- | :--- | :--- |
| **Pure Unindexed `AES-256-GCM` Envelopes** | Strong state-of-the-art authenticated encryption at rest and in transit; zero index leakage. **Mandatory for GDPR Art. 9 special-category data** (medical, biometric, political, religious, criminal records). | Strongest unintelligibility posture when keys remain uncompromised outside the breached database/server (supports Art. 34(3)(a) exemption from individual data-subject notification; controller DPO assessment and Art. 33 supervisory authority review still apply). | Per-tenant or per-data-subject ADEKs generated and wrapped via `CKeyManager` (`generateAccountDataKey`, `wrapAccountKeyForUser` / `wrapKey`) enable **crypto-shredding**: permanently destroying all wrapped ADEK copies renders encrypted records in immutable backups, WAL archives, and cold snapshots cryptographically unrecoverable. |
| **Blind Index (`*_bidx`)** | **Pseudonymisation (Art. 4(5)), NOT anonymisation** under EDPB guidance — because the controller/authorized clients hold `hmacKey` and can re-link records, `*_bidx` tokens remain regulated personal data under GDPR. | Equality and frequency leakage can weaken unintelligibility claims if applied to low-cardinality or structured identifiers; restrict strictly to genuinely high-entropy unique identifiers. | Destroy both the wrapped ADEK and the tenant/subject `hmacKey` (or rotate and drop historical keyring entries) so archived `*_bidx` tokens cannot be re-queried. |
| **Trigrams (`*_trigrams`) & Range Buckets (`*_bucket`)** | Pseudonymised search metadata with structural leakage (character co-occurrence graphs, approximate length, bucket ordering, distribution profiles). **Prohibited on Art. 9 special-category data.** | Auxiliary-dataset trigram graph reconstruction and bucket distribution profiling weaken or negate Art. 34(3)(a) safe-harbor claims on sensitive attributes. | Destroy wrapped ADEKs and `hmacKey`; note that structural trigram/bucket metadata in historical immutable backups retains statistical leakage until backup retention expires. |


