# Katlux Encryption Architecture: Field-Level Encryption, Ingestion & Blind Indexing

> Part of the Katlux Cryptographic Architecture (`@katlux/providers`).
> See [encryption.md](encryption.md) for the master index.

---

## 1. Overview

Katlux supports selective **field-level encryption** across data rows, allowing public identifiers (such as `id`, `status`, `role`) to remain in plaintext for sorting and routing, while sensitive PII (such as `ssn`, `salary`, `email`) is encrypted into individual `IEncryptedPayload` envelopes.

---

## 2. Scalar Field Encryption (`encryptField` / `decryptField`)

Encrypt single fields with contextual AAD binding without allocating dummy wrapper objects (`recordId`, `fieldName`, `baseAad`, and `aadFields` are per-call `IFieldEncryptionContext` options, not cipher constructor options):

```ts
import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

// Use a raw 32-byte binary DEK (Uint8Array / Buffer) or unwrapped non-extractable CryptoKey ADEK
// for row and field encryption (reserve PBKDF2 for user-passphrase KEK derivation).
const cipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_GCM,
  key: Buffer.from(process.env.DATA_KEY_BASE64!, 'base64'),
  kid: 'v1'
})

// Encrypt a single field:
const envelope = await cipher.encryptField('123-45-6789', {
  recordId: 'REC-101',
  fieldName: 'ssn',
  baseAad: 'tenant:corp'
})

// Decrypt verifying contextual AAD:
const plainSSN = await cipher.decryptField(envelope, {
  recordId: 'REC-101',
  fieldName: 'ssn',
  baseAad: 'tenant:corp'
})
```

---

## 3. DataProvider Integration (`AEncryptedClientProvider`)

Supported uniformly across all client providers (`CFlatClientDataProvider`, `CTreeClientDataProvider`):

```ts
import { CFlatClientDataProvider } from '@katlux/providers'

const customerProvider = new CFlatClientDataProvider({
  pageSize: 20,
  encryption: {
    enabled: true,
    // Client-side: retrieve an unwrapped non-extractable CryptoKey ADEK or raw 32-byte Uint8Array DEK.
    // Server-side only: decode a 32-byte Buffer from server-only useRuntimeConfig().dataEncryptionKey or process.env (never runtimeConfig.public).
    key: async () => await useAuth().getUnwrappedAccountDataKey(),
    // Dedicated cryptographically random 256-bit HMAC secret (never a human passphrase; must differ from key).
    hmacKey: async () => await useAuth().getRandom256BitHmacKey(),
    kid: 'tenant-key-v1',
    fields: ['email', 'fullName', 'ssn', 'salary', 'creditCard'],
    searchIndex: true, // Enables search/filter on encrypted fields via CSearchIndex (requires explicit blindIndexFields, trigramFields, or rangeBuckets)
    blindIndexFields: ['email'],
    trigramFields: ['fullName']
  }
})

// Eagerly encrypts sensitive fields; leaves id, role, department in plaintext:
await customerProvider.setData(rawEmployees)

// Large dataset ingestion with progress reporting:
await customerProvider.setDataChunked(largeEmployees, {
  chunkSize: 500,
  onProgress: (p) => console.log(`Encryption progress: ${(p * 100).toFixed(0)}%`)
})

// Lazy Page-Level Decryption:
// loadPageData() decrypts only the active page (pageSize rows) into pageData.
// Plaintext never persists in allData.
```

### Pre-Encrypted Dataset Ingestion (`preEncrypted: true`)
When datasets arrive already encrypted from server endpoints, data providers perform a transient in-memory decryption pass on indexed fields to populate `CSearchIndex` without modifying or leaking persistent ciphertext rows in `allData`. Pre-encrypted ingestion (including batch streaming and SSR hydration) never eagerly populates `decryptedCache`; rows are decrypted and cached lazily on demand when rendered in `pageData`, expanded in trees, filtered, or sorted.

### Protected Extension Hooks (`AEncryptedClientProvider` & `AEncryptionProvider` Subclassing Only)
- **`AEncryptedClientProvider`**: `protected _resolveDecryptedCacheSize(encryption?)`, `protected _createDecryptedCache(maxSize)`, `protected get _decryptedCacheMaxSize()`, `protected _withTransientDecryptedMap(refMap, idMap, fn)`, `protected _decryptRowsOnDemandInChunks(...)`, `protected _buildEncryptedSortKeyMap(...)`, `protected _resolveDecryptedRowsForSlice(slice)`, `protected _containsEncryptedPayload(row)`, `protected _initSearchIndex()`, `protected _getApiUrl()`, `protected encryptRows(rows)`, `protected encryptRowsChunked(rows, options?)`.
- **`AEncryptionProvider`**: Abstract cipher contract (`protected abstract _assertSupportedEnvelopeAlgorithm`, `_resolveEncryptKeyMaterial`, `_sealPayload`, `_resolveDecryptKeyMaterial`, `_unsealPayload`) and lifecycle hooks (`protected _allowsCbcKeyPair`, `_allowsAsymmetricKeyPair`, `_assertKdfAllowed`, `resolveRawKey`, `_resolveEffectiveAad`, `_bindFieldAad`, `_validateEnvelopeMetadata`, `_resolveOutboundKeyringOptions`, `_resolveDecryptionKeyForEnvelope`, `_beginEncryptRecordSession`, `_beginDecryptBatchSession`, `_releaseEncryptKeyMaterial`, `_releaseDecryptKeyMaterial`, `_prepareFieldDecryptContext`, `_finalizeDecryptedRecord`, `_handleDecryptError`). Keyrings (`options.keys`, `setKeyring()`) and blind-index HMAC keys (`options.hmacKey`, `setHmacKey()`) are validated eagerly via `assertValidKeyMaterial` (`ERR_INVALID_KEY_TYPE`, respecting `_allowsCbcKeyPair()` and `_allowsAsymmetricKeyPair()`). `computeBlindIndex` only treats plain objects whose keys are all valid `IBlindIndexOptions` properties as options, rejecting encryption options bags (e.g. `{ key, kid }`) and invalid key types with `ERR_INVALID_KEY_TYPE` instead of falling back to `_hmacKey`. Key resolution (`resolveRawKey`, `_resolveOutboundKeyringOptions`, `_resolveDecryptionKeyForEnvelope`, and Node `resolveRawKeySync`/`resolveRawKeyAsync`) uses nullish-only fallback (`undefined`/`null`) so explicit falsy invalid per-call overrides or keyring entries (`0`, `false`, `NaN`, `''`) fail closed with `ERR_INVALID_KEY_TYPE` or an empty-key error rather than silently falling back to `defaultKey`.

> [!IMPORTANT]
> **Database Auto-Increment Primary-Key `INSERT` AAD Pitfall**:
> Field-level encryption binds `canonical-field-v1` AAD (`aad:<base>|record:<id>|ctx:<sortedFields>|field:<name>`). If a client encrypts a new record **before** a relational database assigns an auto-increment `id`, the ciphertext is sealed with `aad:|field:email`, whereas reading the inserted row back with `id: 42` reconstructs `aad:|record:42|field:email` and fails AES-GCM authentication. Always generate an **immutable client-side primary key** (e.g. UUIDv4/UUIDv7) prior to E2EE field encryption (or bind an immutable correlation key via `getRowId`). See [encryption-wire-format.md](encryption-wire-format.md) for the exact `canonical-field-v1` grammar.

> [!IMPORTANT]
> **Production Key Security & DEK vs. PBKDF2 Salt Budget**:
> - Never hardcode secret passphrases or master encryption keys in client-side bundles, source code, or `useRuntimeConfig().public` (which is serialized into every visitor's browser payload). Always retrieve raw 32-byte binary DEKs (`Buffer`/`Uint8Array`) or unwrapped non-extractable `CryptoKey` ADEKs dynamically from server-only config/KMS or an authenticated session callback.
> - **Avoid direct passphrase PBKDF2 on datatable rows**: Passing a passphrase string with `kdf: 'pbkdf2'` directly to row encryption creates a new random 16-byte salt per provider instance (browser sessions, serverless cold starts, or `perRowSalt: true` migrations). Decrypting a 25–50 row datatable page spanning more than 5 sessions in `strict: true` mode (or 20 in non-strict mode) exceeds the batch DoS budget (`DEFAULT_MAX_SALT_DERIVATIONS`, configurable via `maxSaltDerivations`), throwing `ERR_KDF_SALT_LIMIT_EXCEEDED` and causing multi-second CPU latency. Reserve PBKDF2 for user-passphrase KEK derivation (`CKeyManager.deriveAuthAndEncryptionKeys`).
> - **AES-GCM Rotation Bound**: Rotate symmetric AES-GCM DEKs via keyrings and `reencryptDataset` well before $2^{32}$ (~4.29 billion) field encryptions per key (NIST SP 800-38D).

---

## 4. Blind Index Search & Substring Trigram Indexing (`CSearchIndex`)

Enables fast exact match (`==`, `!=`) and substring search (`in`) over encrypted fields without full dataset decryption.

### Ingestion Pipeline
1. **Normalization**: Normalize plaintext (`NFKC` + lowercase).
2. **Blind Index Token**: Generate exact blind index token via `CKeyManager.computeBlindIndex(plain, hmacKey)` (deriving string `hmacKey` material via `CKeyManager.deriveBlindIndexHmacKey(keyMaterial, { kdfIterations })` using a constant domain salt `'katlux-blind-index-salt-v1'`, defaulting to `600,000` PBKDF2 iterations and capped at `maxAllowedIterations = 1,000,000`, throwing `ERR_EXCESSIVE_KDF_ITERATIONS` above it).
3. **Trigram Slices & Memoized Interning**: Extract 3-character slices via `extractTrigrams(plain)` and hash each trigram with `searchIndex.computeTrigramTokens(plain)`. `CSearchIndex` memoizes repeated `(field, trigram)` and `(field, term)` HMAC derivations in bounded LRU caches (`maxTokenCacheSize`, default `16,384` per cache; purged on `clearKeys()`/`dispose()`), stores interned `uint32` token IDs (`Uint32Array`) in a row-keyed `WeakMap`, and bounds concurrent row indexing in chunks (`100` rows per chunk with event-loop yields).

> [!CAUTION]
> **High-Entropy 256-Bit `hmacKey` Requirement**: Because deterministic blind-index string derivation uses a global static salt (`katlux-blind-index-salt-v1`), **`hmacKey` must always be a cryptographically random 256-bit secret** (a 32-byte `Uint8Array`/`Buffer`, a high-entropy random secret, or a pre-imported HMAC `CryptoKey`) — **never** a human-chosen password. A weak human passphrase used as `hmacKey` is vulnerable to offline dictionary attacks if a database dump leaks.

> [!NOTE]
> **PBKDF2 Iteration Recommendations (`kdfIterations`, No Hardcoded Edge Limit)**: `CKeyManager.deriveBlindIndexHmacKey`, `CSearchIndex`, and `IProviderEncryptionOptions` default to `600,000` PBKDF2 iterations for browser E2EE and standard servers (validating `[1,000, maxAllowedIterations (1,000,000)]` and throwing `ERR_INSUFFICIENT_KDF_ITERATIONS` / `ERR_EXCESSIVE_KDF_ITERATIONS` outside that range). `@katlux/providers` imposes no hardcoded edge cap: if the developer does not specify custom environment requirements, prefer a pre-imported HMAC `CryptoKey` / raw 32-byte secret or `600,000` by default, and recommend `kdfIterations: 100_000` (or a pre-imported `CryptoKey` / `Uint8Array`) when targeting constrained serverless/edge runtimes capped at `100,000` (e.g., **Cloudflare Workers** `workerd`). Developers running their own server or serverless environment can configure any iteration count their runtime supports; ensure client and server share the same `kdfIterations` value if tokens are compared across boundaries.

### Client Filtering & Sorting on Encrypted Envelopes (`decryptedCache` & Sort Guards)
In client-side data providers (`CFlatClientDataProvider` and `CTreeClientDataProvider`), data records in `allData` remain encrypted at rest as ciphertext envelopes (`{ __encrypted: true, ciphertext, iv }`).

1. **Filtering on Encrypted Fields**:
   - **Blind Index (`searchIndex: true`)**: Recommended for large datasets (10,000+ rows). Uses HMAC tokens and trigram hashes without holding plaintext copies of records at rest.
   - **Decrypted Row Cache (`decryptedCache: true`, `maxDecryptedCacheSize?: number`)**: Opt-in bounded LRU in-memory cache (default `5000` rows) holding plaintext row representations for local evaluation across any filter operator (`Equal`, `Contains`, `In`, custom predicates) and sorting without blind index setup. When datasets exceed `maxDecryptedCacheSize`, filtering, sorting, candidate post-verification, and page hydration automatically fall back to bounded chunked on-the-fly decryption so no rows are dropped and sort order stays exact without exceeding the cache bound.
   - **Unconfigured Guard**: Attempting to filter on an encrypted field without `searchIndex` or `decryptedCache` emits an informative console warning. Filter comparisons explicitly guard against `"[object Object]"` string coercion, ensuring raw envelopes never match plaintext queries.

2. **Sorting on Encrypted Fields (Sort Guard)**:
   - Client sorting on encrypted fields without deterministic sortable shadow buckets (`TASK-031`) emits a development warning and leaves dataset order unchanged, preventing broken `"[object Object]"` comparisons.

---

## 5. Backend Persistence & Datatable Encrypted Search

To enable fast exact-match and substring search across AES-256-GCM encrypted records in persisted PostgreSQL/MySQL databases:

### 1. Database Schema
```sql
CREATE TABLE contacts (
    id SERIAL PRIMARY KEY,
    name_encrypted      JSONB NOT NULL,
    email_encrypted     JSONB NOT NULL,
    salary_encrypted    JSONB,
    name_bidx           CHAR(64), -- nullable when plaintext can be null
    email_bidx          CHAR(64), -- nullable when plaintext can be null
    name_trigrams       TEXT[] NOT NULL,
    email_trigrams      TEXT[] NOT NULL,
    role                VARCHAR(100),
    department          VARCHAR(100),
    status              VARCHAR(50) DEFAULT 'Active'
);

-- B-Tree for O(log N) exact lookups:
CREATE INDEX idx_contacts_name_bidx ON contacts (name_bidx);
CREATE INDEX idx_contacts_email_bidx ON contacts (email_bidx);

-- Inverted index for fast array containment substring search:
CREATE INDEX idx_contacts_name_trigrams ON contacts USING GIN (name_trigrams);
CREATE INDEX idx_contacts_email_trigrams ON contacts USING GIN (email_trigrams);
```

### 2. Query Execution
- **Exact Match (`name = $1`)**:
  ```sql
  -- Compute HMAC token in API, then point-lookup using B-Tree:
  SELECT id, name_encrypted, email_encrypted, role FROM contacts WHERE name_bidx = $1;
  ```
- **Substring Search (`name CONTAINS $1`)**:
  ```sql
  -- Extract & hash search query trigrams, then query via array containment operator (@>):
  SELECT id, name_encrypted, email_encrypted, role
  FROM contacts
  WHERE name_trigrams @> $1::text[]
  ORDER BY id ASC
  LIMIT 10 OFFSET 0;
  ```
- **Compound Filtering**:
  ```sql
  WHERE name_trigrams @> $1::text[] AND department = 'Security'
  ```

### 3. Production Best Practices & Security Disclosures (BUG-034)
- **Strict Key Isolation**: Isolate `DATA_ENCRYPTION_KEY` (AES-256-GCM) from `BLIND_INDEX_HMAC_KEY`.
- **Architectural Trust Models**:
  - *End-to-End Zero-Plaintext (Client-Side Query Rewriting)*: In true zero-plaintext architectures, the client computes HMAC search tokens locally using client-held keys (`rewriteEncryptedFilters`) and dispatches only opaque hashes (`name_bidx = <hash>`). The server never observes plaintext search strings.
  - *Server-Side Blind Indexing (Protected Persistence)*: When search queries are sent over HTTP and evaluated on the server, backend database records remain encrypted at rest, but wire transport carries search terms (claims of "zero plaintext over HTTP" do not apply).
- **Leakage Disclosures**:
  - *Deterministic Equality Tokens (`==`, `in`)*: Deterministic HMAC tokens expose dataset frequency distributions. Highly susceptible to dictionary matching and frequency analysis on low-entropy fields. Never blind-index low-cardinality fields (gender, boolean flags, status, city).
  - *Trigram Tokens (Substring Search)*: Expose approximate string length and character combinations.
  - *Safe Fields*: Restrict blind indexing strictly to genuinely high-entropy, unguessable identifiers with dedicated index keys (e.g. email addresses, random UUIDs, cryptographic external tokens). **Do not** treat structured or bounded identifiers such as **national IDs, document numbers, SSNs, tax IDs, or phone numbers** as high-entropy/safe — their predictable formatting makes deterministic blind-index tokens vulnerable to offline enumeration attacks.
- **Short Queries (< 3 chars)**: Substring search requires at least 3 characters to form a valid trigram. Enforce a 3-character minimum in client UI.
- **Client Decryption Pipeline**: API responses return encrypted envelopes (`__encrypted: true`). Frontend `CAPIFlatServerDataProvider` decrypts only the received page slice via `decryptPageRows()` on arrival.

---

## 6. Multi-KID Blind Index Search & Query Resolution (`IBlindIndexKeyring`)

In production environments with periodic cryptographic key rotation, records in storage will be indexed under different key versions (`v1`, `v2`, etc.). Blind index HMAC tokens are deterministic with respect to their key, meaning searching for an exact value under only the active key would fail to find records created before the rotation.

Katlux solves this using `IBlindIndexKeyring` and multi-token query expansion (`computeMultiBlindIndex` and `rewriteEncryptedFilters`).

### Keyring Schema & Lifecycle Statuses

```ts
import type { IBlindIndexKeyring, TBlindIndexKeyStatus } from '@katlux/providers'

const keyring: IBlindIndexKeyring = {
  activeKid: 'bidx-v2',
  keys: {
    'bidx-v2': {
      key: activeHmacKey,
      status: 'active', // Exactly ONE key must be active
      algorithm: 'HMAC'
    },
    'bidx-v1': {
      key: oldHmacKey,
      status: 'search-only', // Historical key used for querying existing rows
      algorithm: 'HMAC'
    },
    'bidx-v0': {
      key: retiredHmacKey,
      status: 'retired', // Completely ignored; rows must already be re-indexed
      algorithm: 'HMAC'
    }
  }
}
```

- `'active'`: Used for all outbound writes (`computeWriteBlindIndex`) and included first in search tokens.
- `'search-only'`: Used during queries (`computeMultiBlindIndex`) to match rows created under historical key versions.
- `'retired'`: Excluded from all token generation. Zero candidate tokens are generated.

### Candidate Token Generation

```ts
import { CKeyManager } from '@katlux/providers'

// Multi-token generation for search (returns tokens for active + search-only keys):
const tokens = await CKeyManager.computeMultiBlindIndex('user@example.com', keyring)
// Output: [token_v2, token_v1] (active key token is always first, de-duplicated)

// Single-token generation for record insertion / update:
const writeToken = await CKeyManager.computeWriteBlindIndex('user@example.com', keyring)
// Output: token_v2
```

### Encrypted Query Rewriting (`rewriteEncryptedFilters`)

When an application receives datatable filter criteria targeting encrypted fields, `rewriteEncryptedFilters` acts as a pure `IDataFilter` AST transformation function (No ORM / No SQL generation), expanding equality and negation predicates into candidate tokens across multi-KID keyrings while preserving compound logical hierarchies (`and`, `or`, `nor`, `nand`):

```ts
import { rewriteEncryptedFilters, EDataFilterOperator, type IDataFilter } from '@katlux/providers'

const rewritten = await rewriteEncryptedFilters(
  [
    { operator: EDataFilterOperator.Equal, field: { email: 'user@example.com' }, active: true },
    { operator: EDataFilterOperator.Equal, field: { status: 'Active' }, active: true } // unencrypted passthrough
  ],
  {
    blindIndexFields: {
      email: {
        keyring: emailKeyring,
        column: 'email_bidx'
      }
    },
    maxCandidateTokens: 500
  }
)

// Output AST (Pure IDataFilter[]):
// [
//   { operator: EDataFilterOperator.In, field: { email_bidx: ['bidx_v2', 'bidx_v1'] }, active: true },
//   { operator: EDataFilterOperator.Equal, field: { status: 'Active' }, active: true }
// ]
// Total tokens generated: rewritten.totalCandidateTokens
```

#### Operator Mapping & Security Guards
- **Equality (`==`) / Set Membership (`in`)**: Expands to `{ operator: EDataFilterOperator.In, field: { [col_bidx]: tokenCandidates }, active: true }` over candidate tokens generated from active and `search-only` keys.
- **Negation (`!=`) / Exclusion (`nin` / `not in`)**: Expands to `{ operator: EDataFilterOperator.NotIn, field: { [col_bidx]: tokenCandidates }, active: true }`.
- **Compound Hierarchies**: Fully preserves logical groupings (`or`, `and`, `nor`, `nand`) without flattening into `AND`.
- **Unsupported Operators Guard (`ERR_BIDX_UNSUPPORTED_OPERATOR`)**: Querying a blind-indexed column with unsupported operators (e.g. `>`, `<`, `>=`, `<=`, `contains`, `startsWith`, `endsWith`, `like`) immediately throws `ERR_BIDX_UNSUPPORTED_OPERATOR`. Plaintext fallback values are never leaked.
- **Pass-through**: Unencrypted fields (e.g. `status = 'Active'`) pass through unmodified in their tree positions.

#### Guard Rails
- `maxCandidateTokens` (default: 500): Prevents query explosion from large `in` lists combined with multiple key versions. Throws `ERR_BIDX_TOO_MANY_CANDIDATES` if exceeded.

---

## 7. Key Rotation Runbook for Blind-Indexed Fields

When rotating a blind index HMAC key:

1. **Step 1: Introduce New Key**:
   - Generate a new HMAC key (`v2`).
   - Add `v2` to the keyring with `status: 'active'`.
   - Demote `v1` from `'active'` to `'search-only'`.
   - Deploy backend/client updates. Queries will now check both `v2` and `v1` tokens; new/updated rows will receive `v2` tokens.

2. **Step 2: Background Re-Indexing**:
   - Run a background migration job iterating over records that still have `v1` blind indexes.
   - For each record, recompute the blind index using `computeWriteBlindIndex` (`v2`) and update the row's `_bidx` column.

3. **Step 3: Retire Old Key**:
   - Once all rows have been updated to `v2`, update `v1` to `status: 'retired'`.
   - Remove `v1` key material in the subsequent release.

> [!TIP]
> **Information Leakage Trade-off**: Keeping historical keys in `'search-only'` mode expands SQL queries to test multiple HMAC hashes per search term. To minimize index leakage and maintain optimal query performance, complete Step 2 (background re-indexing) promptly so older keys can be transitioned to `'retired'`.

---

## 8. Field Suitability Matrix & Threat Modeling ("Hangi Alanlar İçin?")

Selecting an appropriate cryptographic representation for data fields requires balancing **query capability** against **information leakage**:

| Storage / Query Strategy | Suitable Fields / Data Types | Required Entropy | Supported Query Capabilities | Information Leakage & Cryptographic Tradeoffs | Recommended Best Practice |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Plaintext / Unencrypted** | Public IDs, system timestamps, foreign keys, non-sensitive categories (e.g. `id`, `created_at`, `status`, `role`) | Public / Any | Full SQL & AST query expressions (`=`, `!=`, `<`, `>`, `LIKE`, `IN`, Sorting, Grouping) | Zero confidentiality. Visible to storage admins, database dumps, and query logs. | **Use for operational metadata & relations**. Do not encrypt fields required for high-throughput relational joins or non-sensitive filters. |
| **Standard AES-256-GCM Envelope Encryption** | Highly sensitive PII, passwords, private keys, medical notes, credit card CVVs, national IDs / document numbers / SSNs / tax IDs, phone numbers, rich text payloads | High or Low | None (direct ciphertext storage only; decrypted in client memory or authorized application layer) | Zero index leakage. Randomized IV/nonce ensures identical plaintexts yield completely different ciphertexts. Immune to frequency analysis and enumeration. | **Gold standard for confidential data**. Use whenever fields do not require server-side filtering, searching, or indexing. |
| **Blind Index Equality Token (HMAC-SHA256)** | High-entropy, unguessable identifiers: `email`, random `uuid`, `external_token_id` | **High Entropy Only** | Exact match (`==`, `!=`, `IN`, `NOT IN`) via B-Tree index on `*_bidx` column | Deterministic token preserves equality and frequency distributions. Duplicates and recurring values are observable. | **Use strictly for exact lookups of high-entropy identifiers**. Always use a dedicated HMAC key separated from the DEK. Never apply to low-cardinality fields or structured/bounded IDs (national IDs, document numbers, SSNs, tax IDs, phone numbers) due to offline enumeration risk. |
| **Trigram Substring Search** | Long, high-entropy textual strings requiring substring/contains queries: `full_name`, `address_line`, `company_name` | **High to Medium Entropy** | Substring / Contains search via GIN inverted index (`@>` array containment) on `*_trigrams` | Leaks approximate string length and character co-occurrence frequencies. | **Use with caution on high-entropy text**. Enforce 3+ character minimum query length in client UI. Do not apply to small discrete enum sets. |
| **Deterministic Shadow-Bucket Range Index (`RFC-001` / `TASK-031` / `DEBT-042`)** | Coarse dates (`created_at` by year/quarter), non-PII metrics, or broad compliant financial bands | Low to Medium | Range queries (`>`, `<`, `>=`, `<=`, `BETWEEN`) on discretized bucket tokens | **Not zero-leakage.** Reveals value frequency distributions, bucket order relations, and empirical distribution profiles. | **DO NOT USE narrow buckets on high-sensitivity PII** (`salary`, `age`, `birthDate`, `creditScore`). Leave sensitive attributes unindexed (`AES-256-GCM`) or restrict strictly to broad tiers (`$25,000+` salary bands, `'year'` dates); enforce minimum width (`ERR_BUCKET_STEP_TOO_NARROW`). |

### Low-Cardinality Column Warning & Frequency Analysis Attacks
> [!CAUTION]
> **Strict Prohibition on Low-Cardinality Blind Indexing**:
> Deterministic HMAC tokens preserve frequency distribution. In low-cardinality columns (e.g. `gender` [M/F], boolean flags [true/false], order status ['pending', 'shipped', 'delivered'], or country codes), an observer who accesses the encrypted table or query stream can match token frequencies against known population statistics (e.g., 51% female vs 49% male) and instantly deduce the plaintext values without knowing the HMAC secret key.
>
> If a field has fewer than 1,000 distinct possible values in the domain, or consists of common dictionary words, **do NOT blind index it**. Use standard envelope encryption combined with in-memory client filtering (`decryptedCache: true`) or leave operational flags in plaintext.


