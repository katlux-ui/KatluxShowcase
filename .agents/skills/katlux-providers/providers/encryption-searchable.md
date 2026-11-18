# Katlux Encryption Architecture: Searchable Encryption, Threat Model & Field Suitability

> Part of the Katlux Cryptographic Architecture (`@katlux/providers`).
> See [encryption.md](encryption.md) for the master index.
> Related: [encryption-field-level.md](encryption-field-level.md) · [encryption-threat-model.md](encryption-threat-model.md)

---

## 1. Overview & Architectural Intent

Standard cryptographic envelope encryption (AES-256-GCM) produces randomized ciphertext using fresh, unpredictable 96-bit initialization vectors (IVs) for every encryption operation. While this guarantees semantic security (IND-CPA), it makes direct searching, point lookups, and substring matching impossible on ciphertext columns without decrypting the entire database.

Katlux solves privacy-preserving queries through a decoupled, multi-tiered searchable encryption architecture:
1. **Confidentiality Layer**: AES-256-GCM envelope encryption stores the primary record payload.
2. **Deterministic Exact-Match Indexing**: HMAC-SHA256 blind indexing (`_bidx`) provides $O(\log N)$ exact lookups via standard database B-Trees.
3. **Substring Matching**: Trigram set hashing (`_trigrams`) enables partial queries via PostgreSQL GIN or MySQL fulltext inverted indexes.
4. **Multi-Era Keyring Support**: `rewriteEncryptedFilters` rewrites high-level AST queries into candidate token arrays (`IN (...)`) across multiple key versions (`active`, `search-only`).

---

## 2. Threat Model, Controlled Information Leakage & Feature Toggles

> [!WARNING]
> **Controlled Leakage in Searchable Symmetric Encryption (SSE)**:
> In enterprise cryptography, there is a fundamental law: you cannot have zero metadata leakage while simultaneously running performant index queries over ciphertext.
> Katlux makes every searchable capability an **explicit opt-in feature toggle** so developers maintain complete governance over what metadata is exposed to database storage and query observers.

### The 4 Searchable Feature Toggles & Security Warnings

```
           [Raw Encrypted Data (AES-256-GCM)]
                          │
       ┌──────────────────┼──────────────────┬──────────────────┐
       ▼                  ▼                  ▼                  ▼
1. blindIndex       2. trigrams        3. rangeBuckets    4. decryptedCache
(Exact match)       (Substring >= 3)   (Coarse ranges)    (Client RAM cache)
• Leaks: Frequency  • Leaks: Substring • Leaks: Coarse    • Leaks: RAM
  distribution        overlaps & len     interval tags      persistence
```

1. **`blindIndex` (`_bidx`) [Toggle 1 - Opt-In]**:
   - **Enables**: Exact match (`==`, `!=`, `in`, `nin`).
   - **Controlled Leak**: Deterministic equality preserves frequency distribution.
   - **Security Warning**:
     > [!CAUTION]
     > **Never blind-index low-cardinality fields.** If applied to status, boolean, gender, or small enums, an attacker can recover plaintexts via frequency analysis without having the HMAC key. Apply strictly to high-entropy unique identifiers (email, SSN, UUID, phone).
2. **`trigrams` (`_trigrams`) [Toggle 2 - Opt-In]**:
   - **Enables**: Substring search (`contains`, `like`) for terms $\ge 3$ characters.
   - **Controlled Leak**: Substring overlap patterns and approximate string length.
   - **Security Warning**:
     > [!WARNING]
     > Do not enable trigrams on confidential tokens, passwords, or short secrets. Substring queries $< 3$ characters throw `ERR_TRIGRAM_QUERY_TOO_SHORT` to enforce vocabulary integrity.
3. **`rangeBuckets` (`_bucket`) [Toggle 3 - Opt-In Deterministic Shadow-Bucket Range Index]**:
   - **Enables**: Range operators (`<`, `<=`, `>`, `>=`, `between`) and coarse bucket sorting.
   - **Controlled Leak**: **Not IND-CPA / Not Zero-Leakage.** Deterministic bucket tokens reveal record value frequency distributions, bucket ordering relations, and distribution profiles (coarse Order-Preserving Encryption equivalence) in companion persistence columns.
   - **Minimum Width Guard (`ERR_BUCKET_STEP_TOO_NARROW`)**: Stepped widths and tier gaps below `DEFAULT_MIN_BUCKET_STEP` (`100`) are rejected unless `minStep` / `minBucketWidth` or `allowNarrowStep: true` is explicitly configured.
   - **Security Warning ("Do Not Use" Sensitive Field Guidance)**:
     > [!CAUTION]
     > **DO NOT USE fine-grained deterministic range buckets on high-sensitivity personal data** (`salary`, `age`, `birthDate`, `creditScore`, `income`, `ssn`) — distribution profiling and order inference attacks apply. Either leave these columns as unindexed **AES-256-GCM** envelope ciphertext (filtered client-side after decryption), or use broad tier bands only where compliance permits (e.g., `$25,000+` salary bands or `'year'`/`'quarter'` date granularity).
4. **`decryptedCache` [Toggle 4 - Opt-In Client Memory]**:
   - **Enables**: Re-rendering and navigating back and forth across previously loaded pages without re-running CPU-intensive WebCrypto AES decryption.
   - **Controlled Leak**: Decrypted rows are retained in client JavaScript memory (`WeakMap`/RAM) until page unmount.
   - **Security Notice**: Disabled by default (`false`) to ensure high-security terminals automatically garbage-collect decrypted records upon page transitions.

---

### 2.1 Client-Side On-the-Fly Lazy Decryption & Verification Lifecycle

A common misconception is that client-side providers decrypt the entire dataset into memory. **They do not**:
1. **Bulk Ciphertext Storage**: The entire ingested dataset (`allData` / `_data`) remains 100% encrypted in browser memory (`__encrypted_payload__`).
2. **Ciphertext Index Evaluation (Stage 1)**: When a user filters or searches, [`CSearchIndex`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts) evaluates queries against the in-memory HMAC tokens and bucket tags—without decrypting unneeded rows.
3. **Stage-2 Verification Dispatch (`requiresPostVerification`)**:
   - **Exact Matches (`==`, `!=`, discrete array `in`)**: HMAC-SHA256 has zero false positives. Only the active `pageSize` page slice (`_rowMap.slice(startIndex, endIndex)`) is lazily decrypted.
   - **Fuzzy / Trigram Queries, Range Buckets, and Short Queries ($< 3$ chars)**: Candidate rows identified in stage 1 are decrypted and verified using `verifyDecryptedRows(candidates, filter)` (or `verifyDecryptedRow` in `CTreeClientDataProvider`) to compute the exact `rowCount` and prevent under-filled or empty pages before pagination slicing.
4. **Tree Provider Verification**: In [`CTreeClientDataProvider`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts), candidate matching nodes are decrypted, verified with `verifyDecryptedRow`, and the visible ancestor and descendant tree hierarchy is built strictly from verified nodes.
5. **Memory Cleanup**: Decrypted rows are rendered to `pageData`. Navigating away allows the browser to garbage-collect the previous page slice unless `decryptedCache: true` is explicitly opted into.

---

### 2.2 Server-Side Database Query Limitations

When querying encrypted persistence columns on the server (`CAPIFlatServerDataProvider`, `CAPITreeServerDataProvider`, `batchLoad: "onDemand"`):
- ❌ **No SQL `ORDER BY` on Encrypted Columns**: AES-256-GCM ciphertext and HMAC digests are cryptographically randomized. You cannot sort alphabetically or numerically in SQL on ciphertext columns. (Sorting must occur on the client, or coarsely by bucket).
- ❌ **No Database Aggregations**: SQL `SUM(salary)`, `AVG(salary)`, `MIN(salary)` cannot be computed in the database on encrypted columns.
- ❌ **Substrings $< 3$ Characters**: Substrings with 1 or 2 characters cannot form trigrams and are rejected.

---

## 3. Field Suitability Matrix ("Hangi Alanlar İçin?")

Selecting an appropriate cryptographic representation for application fields requires balancing query utility against privacy exposure:

| Storage / Query Strategy | Suitable Fields / Data Types | Required Entropy | Supported Query Capabilities | Information Leakage & Cryptographic Tradeoffs | Recommended Best Practice |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Plaintext / Unencrypted** | Public IDs, system timestamps, foreign keys, non-sensitive categories (e.g. `id`, `created_at`, `status`, `role`) | Public / Any | Full SQL & AST query expressions (`=`, `!=`, `<`, `>`, `LIKE`, `IN`, Sorting, Grouping) | Zero confidentiality. Visible to storage admins, database dumps, and query logs. | **Use for operational metadata & relations**. Do not encrypt fields required for high-throughput relational joins or non-sensitive filters. |
| **Standard AES-256-GCM Envelope Encryption** | Highly sensitive PII, passwords, private keys, medical notes, credit card CVVs, rich text payloads (e.g. `medical_notes`, `api_secret`, `cvv`) | High or Low | None (direct ciphertext storage only; decrypted in client memory or authorized application layer) | Zero index leakage. Randomized IV/nonce ensures identical plaintexts yield completely different ciphertexts. Immune to frequency analysis. | **Gold standard for confidential data**. Use whenever fields do not require server-side filtering, searching, or indexing. |
| **Blind Index Equality Token (HMAC-SHA256)** | High-entropy unique / semi-unique identifiers: `email`, `ssn`, `tax_id`, `phone_number`, `national_id`, `uuid` | **High Entropy Only** | Exact match (`==`, `!=`, `IN`, `NOT IN`) via B-Tree index on `*_bidx` column | Deterministic token preserves equality and frequency distributions. Duplicates and recurring values are observable. | **Use strictly for exact lookups of high-entropy identifiers**. Always use a dedicated HMAC key separated from the DEK. Never apply to low-cardinality fields. |
| **Trigram Substring Search** | Long, high-entropy textual strings requiring substring/contains queries: `full_name`, `address_line`, `company_name` | **High to Medium Entropy** | Substring / Contains search via GIN inverted index (`@>` array containment) on `*_trigrams` | Leaks approximate string length and character co-occurrence frequencies. | **Use with caution on high-entropy text**. Enforce 3+ character minimum query length in client UI. Do not apply to small discrete enum sets. |
| **Deterministic Shadow-Bucket Range Index (`RFC-001` / `TASK-031` / `DEBT-042`)** | Coarse dates (`created_at` by year/quarter), non-PII counters, or compliant broad financial bands | Low to Medium | Range queries (`>`, `<`, `>=`, `<=`, `BETWEEN`) on discretized bucket keys | **Not zero-leakage.** Reveals bucket membership frequency, bucket order relations, and value distribution profiles (coarse OPE-equivalent leakage). | **DO NOT USE narrow buckets on high-sensitivity PII** (`salary`, `age`, `birthDate`, `creditScore`). Leave sensitive attributes unindexed (`AES-256-GCM`) or restrict strictly to broad tiers (e.g., `$25,000+` salary bands, `'year'` dates); enforce minimum step widths (`DEFAULT_MIN_BUCKET_STEP = 100`). |

---

## 4. Query Rewriting & Multi-Era Keyrings (`rewriteEncryptedFilters`)

When an application searches on an encrypted column across multiple key rotation eras, `rewriteEncryptedFilters` automatically expands equality, substring, and range AST nodes across active and search-only keys or discrete shadow buckets without generating SQL strings or coupling to ORMs:

```ts
import { rewriteEncryptedFilters, EDataFilterOperator, type IDataFilter } from '@katlux/providers'

const blindIndexKeyring = {
  activeKid: 'k2026',
  keys: {
    k2025: { key: hmacKey2025, status: 'search-only' },
    k2026: { key: hmacKey2026, status: 'active' }
  }
}

// User query on encrypted fields:
const filters: IDataFilter[] = [
  { operator: EDataFilterOperator.Equal, field: { email: 'alice@securesuite.io' }, active: true },
  { operator: 'contains' as any, field: { name: 'Elena' }, active: true },
  { operator: EDataFilterOperator.GreaterThanOrEqual, field: { salary: 82000 }, active: true }
]

// Pure AST transformation (no SQL / no ORM coupling):
const rewritten = await rewriteEncryptedFilters(filters, {
  blindIndexFields: {
    email: { column: 'email_bidx', keyring: blindIndexKeyring }
  },
  trigramFields: {
    name: { column: 'name_trigrams', keyring: blindIndexKeyring }
  },
  rangeBuckets: {
    salary: { type: 'stepped', step: 25000 }
  }
})

// Output AST:
// [
//   { operator: EDataFilterOperator.In, field: { email_bidx: ['token_k2026...', 'token_k2025...'] }, active: true },
//   { operator: 'contains', field: { name_trigrams: ['tri1_k2026...', 'tri1_k2025...'] }, active: true },
//   { operator: EDataFilterOperator.In, field: { salary_bucket: ['75000-99999', '100000-124999'] }, active: true }
// ]
```

### Safety Guards
- **Unsupported Operators Guard (`ERR_BIDX_UNSUPPORTED_OPERATOR`)**: Attempting range operations on a blind index column without shadow bucketing throws `ERR_BIDX_UNSUPPORTED_OPERATOR` to prevent unencrypted plaintext leakage.
- **Short Query Guard (`ERR_TRIGRAM_QUERY_TOO_SHORT`)**: Substring queries with fewer than 3 characters throw `ERR_TRIGRAM_QUERY_TOO_SHORT` to enforce vocabulary integrity.
- **Candidate Token Cap (`maxCandidateTokens`)**: Protects against query explosion by limiting generated tokens (default: 500).
- **Edge / Serverless `kdfIterations` Limit**: `CKeyManager.deriveBlindIndexHmacKey` and `CSearchIndex` default to `310,000` PBKDF2 iterations for browser E2EE. Edge runtimes such as **Cloudflare Workers** cap WebCrypto PBKDF2 at `100,000` iterations (`NotSupportedError`); pass `{ kdfIterations: 100_000 }` (matching between client and server if deriving from the same passphrase) or supply a pre-imported HMAC `CryptoKey`.

---

## 5. Persistence Schema & Query Execution

```sql
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    email_encrypted   JSONB NOT NULL,
    email_bidx        CHAR(64) NOT NULL,
    email_trigrams    TEXT[] NOT NULL,
    status            VARCHAR(50) DEFAULT 'Active'
);

-- Fast B-Tree index for exact lookups:
CREATE INDEX idx_users_email_bidx ON users (email_bidx);

-- Inverted GIN index for substring containment:
CREATE INDEX idx_users_email_trigrams ON users USING GIN (email_trigrams);
```

Exact match query:
```sql
SELECT id, email_encrypted FROM users WHERE email_bidx = ANY($1::char(64)[]);
```

Substring query:
```sql
SELECT id, email_encrypted FROM users WHERE email_trigrams @> $1::text[];
```

---

## 6. Deterministic Shadow-Bucket Range Index Recipes & Security Disclaimer (`TASK-031` / `DEBT-042`)

> [!CAUTION]
> **Security Disclaimer & Sensitive Field ("Do Not Use") Guidance**:
> `rangeBuckets` implements a **Deterministic Shadow-Bucket Range Index**, NOT a zero-leakage or IND-CPA scheme. Observers with access to persistence columns or queries can infer **value frequency distributions**, **bucket ordering relations**, and **empirical distribution profiles** across records.
> - **Minimum Bucket Width Guard**: `rangeBucketing.ts` enforces `DEFAULT_MIN_BUCKET_STEP = 100` (throwing `ERR_BUCKET_STEP_TOO_NARROW` on micro-buckets such as `step: 1` or `step: 10` unless overridden via `minStep` / `minBucketWidth` or explicit `allowNarrowStep: true`).
> - **DO NOT USE** narrow steps or fine date granularities (`'week'`, `'day'`) on high-sensitivity personal attributes (`salary`, `age`, `birthDate`, `creditScore`). For sensitive PII, keep fields unindexed with `AES-256-GCM` or use broad tiers (e.g., `$25,000+` salary bands or `'year'` birth-date granularity) where compliance permits.

To support coarse range filtering (`<`, `<=`, `>`, `>=`, `between`) on encrypted numeric or date columns under these constraints, configure `rangeBuckets` with broad bands:

```ts
import { CFlatClientDataProvider, EDataFilterOperator } from '@katlux/providers'

const provider = new CFlatClientDataProvider({
  idKey: 'id',
  pageSize: 10,
  encryption: {
    enabled: true,
    key: 'master-encryption-secret',
    fields: ['salary', 'birthDate'],
    rangeBuckets: {
      // Broad $25k+ tier bands for sensitive compensation data
      salary: { type: 'tier', thresholds: [0, 25000, 50000, 75000, 100000, 250000] },
      birthDate: { type: 'date', granularity: 'year' }
    }
  }
})

// Query: salary >= 82000
// Stage 1 (Coarse Matching): CSearchIndex resolves eligible tier keys ('75000-99999', '100000-249999', '>=250000')
// Stage 2 (Fine-Grained Verification): Provider lazily decrypts the current page slice and eliminates false positives (e.g. 76k)
provider.setFilter({
  operator: EDataFilterOperator.GreaterThanOrEqual,
  field: { salary: 82000 },
  active: true
})
```

### Supported Bucketing Strategies
- **Date Granularities**: `'year'` (`2026`), `'quarter'` (`2026-Q1`), `'month'` (`2026-03`), `'week'` (`2026-W08`), `'day'` (`2026-03-15`). Avoid `'week'`/`'day'` on `birthDate` / `dob` (emits a configuration warning unless `allowNarrowGranularity: true`).
- **Stepped Numeric**: `{ type: 'stepped', step: 25000, min?: 0, minStep?: number, allowNarrowStep?: boolean }` -> `'0-24999'`, `'25000-49999'`, `'75000-99999'`. Rejects widths below `DEFAULT_MIN_BUCKET_STEP` (`100`) with `ERR_BUCKET_STEP_TOO_NARROW`.
- **Threshold / Tier Numeric (Recommended for sensitive fields)**: `{ type: 'tier', thresholds: [0, 25000, 50000, 100000, 250000] }` -> `'<0'`, `'0-24999'`, `'25000-49999'`, `'50000-99999'`, `'>=250000'`. Enforces minimum threshold gaps unless overridden.


