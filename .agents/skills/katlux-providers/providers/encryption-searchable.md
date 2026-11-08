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

## 2. Threat Model & Cryptographic Tradeoffs

### Information Leakage Boundaries
- **Equality & Frequency Distribution Leakage**:
  - Deterministic HMAC tokens satisfy the property: $m_1 = m_2 \iff \text{HMAC}(m_1) = \text{HMAC}(m_2)$.
  - Any observer who captures database tables, query logs, or wire tokens can observe duplicate counts and calculate the exact frequency distribution of the indexed column.
- **Low-Cardinality Frequency Analysis Vulnerability**:
  - For columns with low cardinality (few distinct values such as `gender`, `is_active`, `country`, `order_status`), an adversary can map tokens back to plaintext by comparing token frequency ranks with publicly known demographic or domain distributions.
  - **No HMAC key is needed** to break low-cardinality blind indexes via frequency analysis.
- **Trigram Substring Leakage**:
  - Exposing hashed 3-character sets leaks approximate term length and character co-occurrence patterns, enabling partial vocabulary inference.

### Security Directives & Cardinality Rules
> [!CAUTION]
> **Strict Rule on Low-Cardinality Columns**:
> - **NEVER** apply blind indexing or trigram indexing to boolean, enum, category, or low-cardinality fields ($< 1,000$ distinct domain values).
> - **ONLY** use blind indexing on **high-entropy** unique or semi-unique identifiers (`email`, `ssn`, `tax_id`, `phone_number`, `uuid`, `account_number`).
> - Keep dedicated index HMAC keys (`hmacKey`) strictly isolated from the Data Encryption Key (DEK).

---

## 3. Field Suitability Matrix ("Hangi Alanlar İçin?")

Selecting an appropriate cryptographic representation for application fields requires balancing query utility against privacy exposure:

| Storage / Query Strategy | Suitable Fields / Data Types | Required Entropy | Supported Query Capabilities | Information Leakage & Cryptographic Tradeoffs | Recommended Best Practice |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Plaintext / Unencrypted** | Public IDs, system timestamps, foreign keys, non-sensitive categories (e.g. `id`, `created_at`, `status`, `role`) | Public / Any | Full SQL & AST query expressions (`=`, `!=`, `<`, `>`, `LIKE`, `IN`, Sorting, Grouping) | Zero confidentiality. Visible to storage admins, database dumps, and query logs. | **Use for operational metadata & relations**. Do not encrypt fields required for high-throughput relational joins or non-sensitive filters. |
| **Standard AES-256-GCM Envelope Encryption** | Highly sensitive PII, passwords, private keys, medical notes, credit card CVVs, rich text payloads (e.g. `medical_notes`, `api_secret`, `cvv`) | High or Low | None (direct ciphertext storage only; decrypted in client memory or authorized application layer) | Zero index leakage. Randomized IV/nonce ensures identical plaintexts yield completely different ciphertexts. Immune to frequency analysis. | **Gold standard for confidential data**. Use whenever fields do not require server-side filtering, searching, or indexing. |
| **Blind Index Equality Token (HMAC-SHA256)** | High-entropy unique / semi-unique identifiers: `email`, `ssn`, `tax_id`, `phone_number`, `national_id`, `uuid` | **High Entropy Only** | Exact match (`==`, `!=`, `IN`, `NOT IN`) via B-Tree index on `*_bidx` column | Deterministic token preserves equality and frequency distributions. Duplicates and recurring values are observable. | **Use strictly for exact lookups of high-entropy identifiers**. Always use a dedicated HMAC key separated from the DEK. Never apply to low-cardinality fields. |
| **Trigram Substring Search** | Long, high-entropy textual strings requiring substring/contains queries: `full_name`, `address_line`, `company_name` | **High to Medium Entropy** | Substring / Contains search via GIN inverted index (`@>` array containment) on `*_trigrams` | Leaks approximate string length and character co-occurrence frequencies. | **Use with caution on high-entropy text**. Enforce 3+ character minimum query length in client UI. Do not apply to small discrete enum sets. |
| **Shadow Bucketing / Range Tokens (RFC-001 / TASK-031)** | Numeric ranges, dates, monetary amounts, age groups, salaries (e.g. `salary_bucket`, `created_date_bucket`, `credit_score_range`) | Low to Medium | Range queries (`>`, `<`, `>=`, `<=`, `BETWEEN`) on discretized bucket values | Coarse range leakage. Reveals which discrete bucket (e.g. `$50k-$75k`, `2026-Q1`) a record falls into. | **Recommended when range search is strictly necessary**. Tune bucket granularity to balance query precision against distribution leakage. |

---

## 4. Query Rewriting & Multi-Era Keyrings (`rewriteEncryptedFilters`)

When an application searches on an encrypted column across multiple key rotation eras, `rewriteEncryptedFilters` automatically expands equality and negation AST nodes across active and search-only keys:

```ts
import { rewriteEncryptedFilters, EDataFilterOperator, type IDataFilter } from '@katlux/providers'

const blindIndexKeyring = {
  activeKid: 'k2026',
  keys: {
    k2025: { key: hmacKey2025, status: 'search-only' },
    k2026: { key: hmacKey2026, status: 'active' }
  }
}

// User query on encrypted field:
const filters: IDataFilter[] = [
  { operator: EDataFilterOperator.Equal, field: { email: 'alice@securesuite.io' }, active: true }
]

// Pure AST transformation (no SQL / no ORM coupling):
const rewritten = await rewriteEncryptedFilters(filters, {
  blindIndexFields: {
    email: {
      column: 'email_bidx',
      keyring: blindIndexKeyring
    }
  }
})

// Output AST:
// [
//   {
//     operator: EDataFilterOperator.In,
//     field: { email_bidx: ['token_k2026...', 'token_k2025...'] },
//     active: true
//   }
// ]
```

### Safety Guards
- **Unsupported Operators Guard (`ERR_BIDX_UNSUPPORTED_OPERATOR`)**: Attempting range operations (`>`, `<`, `<=`, `>=`) or `like` on a blind index column throws `ERR_BIDX_UNSUPPORTED_OPERATOR` to prevent unencrypted plaintext leakage.
- **Candidate Token Cap (`maxCandidateTokens`)**: Protects against query explosion by limiting generated tokens (default: 500).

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

## 6. Plaintext Shadow Bucketing Recipes & Range Queries (`TASK-031`)

To support range filtering (`<`, `<=`, `>`, `>=`, `between`) and sorting on encrypted numeric or date columns without leaking order via OPE, configure `rangeBuckets`:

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
      salary: { type: 'stepped', step: 25000 },
      birthDate: { type: 'date', granularity: 'year' }
    }
  }
})

// Query: salary >= 82000
// Stage 1 (Coarse Matching): CSearchIndex resolves eligible bucket keys (75000-99999, 100000-124999...)
// Stage 2 (Fine-Grained Verification): Provider lazily decrypts the current page slice and eliminates false positives (e.g. 76k)
provider.setFilter({
  operator: EDataFilterOperator.GreaterThanOrEqual,
  field: { salary: 82000 },
  active: true
})
```

### Supported Bucketing Strategies
- **Date Granularities**: `'year'` (`2026`), `'quarter'` (`2026-Q1`), `'month'` (`2026-03`), `'week'` (`2026-W08`), `'day'` (`2026-03-15`).
- **Stepped Numeric**: `{ type: 'stepped', step: 25000, min?: 0 }` -> `'0-24999'`, `'25000-49999'`, `'75000-99999'`.
- **Threshold / Tier Numeric**: `{ type: 'tier', thresholds: [0, 25000, 50000, 100000] }` -> `'<0'`, `'0-24999'`, `'25000-49999'`, `'>=100000'`.


