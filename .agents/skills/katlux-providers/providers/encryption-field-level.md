# Katlux Encryption Architecture: Field-Level Encryption, Ingestion & Blind Indexing

> Part of the Katlux Cryptographic Architecture (`@katlux/providers`).
> See [encryption.md](encryption.md) for the master index.

---

## 1. Overview

Katlux supports selective **field-level encryption** across data rows, allowing public identifiers (such as `id`, `status`, `role`) to remain in plaintext for sorting and routing, while sensitive PII (such as `ssn`, `salary`, `email`) is encrypted into individual `IEncryptedPayload` envelopes.

---

## 2. Scalar Field Encryption (`encryptField` / `decryptField`)

Encrypt single fields with contextual AAD binding without allocating dummy wrapper objects:

```ts
import { CWebCryptoEncryptionProvider } from '@katlux/providers'

const cipher = new CWebCryptoEncryptionProvider({
  key: process.env.DATA_KEY,
  kid: 'v1',
  baseAad: 'tenant:corp'
})

// Encrypt a single field:
const envelope = await cipher.encryptField('123-45-6789', {
  recordId: 'REC-101',
  fieldName: 'ssn'
})

// Decrypt verifying contextual AAD:
const plainSSN = await cipher.decryptField(envelope, {
  recordId: 'REC-101',
  fieldName: 'ssn'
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
    key: 'secret-key-32-chars-long-12345!',
    kid: 'tenant-key-v1',
    fields: ['ssn', 'salary', 'creditCard'],
    searchIndex: true // Enables search/filter on encrypted fields via CSearchIndex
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
When datasets arrive already encrypted from server endpoints, data providers perform a transient in-memory decryption pass on indexed fields to populate `CSearchIndex` without modifying or leaking persistent ciphertext rows in `allData`.

---

## 4. Blind Index Search & Substring Trigram Indexing (`CSearchIndex`)

Enables fast exact match (`==`, `!=`) and substring search (`in`) over encrypted fields without full dataset decryption.

### Ingestion Pipeline
1. **Normalization**: Normalize plaintext (`NFKC` + lowercase).
2. **Blind Index Token**: Generate exact blind index token via `CKeyManager.computeBlindIndex(plain, hmacKey)`.
3. **Trigram Slices**: Extract 3-character slices via `extractTrigrams(plain)` and hash each trigram with `searchIndex.computeTrigramTokens(plain)`.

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
    name_bidx           CHAR(64) NOT NULL,
    email_bidx          CHAR(64) NOT NULL,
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

### 3. Production Best Practices
- **Strict Key Isolation**: Isolate `DATA_ENCRYPTION_KEY` (AES-256-GCM) from `BLIND_INDEX_HMAC_KEY`.
- **Short Queries (< 3 chars)**: Substring search requires at least 3 characters to form a valid trigram. Enforce a 3-character minimum in client UI.
- **Low-Cardinality Isolation**: Never blind index low-cardinality fields (boolean flags, binary status) to prevent frequency analysis leakage.
- **Client Decryption Pipeline**: API responses return encrypted envelopes (`__encrypted: true`). Frontend `CAPIFlatServerDataProvider` decrypts only the received page slice via `decryptPageRows()` on arrival.
