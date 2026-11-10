# [RFC-001] Encrypted Field Filtering and Search Architecture

- **Status**: `[x] CLOSED` (Implementation complete across client and server tiers via `CSearchIndex`, `rangeBucketing`, and `rewriteEncryptedFilters`)
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers`
- **Related Task**: `[DEBT-005]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/completed-tasks/DEBT-005-local-provider-encryption.md)

---

## Implementation Progress
- [x] **Client-side Blind Indexing (`CSearchIndex`)**: Deterministic HMAC-SHA256 blind indexing for exact match (`==`, `!=`, `in`).
- [x] **Client-side Trigram Substring Search**: 3-character trigram extraction and evaluation in `CSearchIndex` for `contains` filtering without decrypting all rows upfront.
- [x] **Client Data Provider Integration**: Ingested in `CFlatClientDataProvider` and `CTreeClientDataProvider`.
- [x] **Multi-KID Blind Index Search & Query Resolution (`TASK-039`)**: Keyring rotation support (`active`, `search-only`, `retired`) with `computeMultiBlindIndex`, `computeWriteBlindIndex`, and `rewriteEncryptedFilters` supporting PostgreSQL array containment (`= ANY`, `!= ALL`) and SQLite/MySQL chunked `IN` queries.
- [x] **Range Queries (`<`, `>`, `<=`, `>=`)**: Plaintext shadow bucketing for dates/numbers. ([TASK-031](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-031-encrypted-range-queries-shadow-bucketing.md))
- [x] **Server-Side Data Providers Middleware**: Automated persistence query rewriting layer for `CAPIFlatServerDataProvider` and `CAPITreeServerDataProvider`. ([TASK-032](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-032-server-provider-encrypted-query-middleware.md))

---

## Architecture & Subsystem Relationships (`RFC-001` vs `TASK-031` vs `TASK-032`)

The Katlux searchable encryption framework is divided into three coordinated layers:

1. **`RFC-001` (Architectural Master Specification)**:
   - Defines the threat model, information leakage boundaries, and cryptographic principles (domain separation, multi-era key rotation, lazy page decryption, and field suitability).
   - Coordinates exact matching (`_bidx`), substring matching (`_trigrams`), and range querying (`_bucket`) across both client and server data provider engines.

2. **`TASK-031` (Client-Side Range Queries via Plaintext Shadow Bucketing)**:
   - Provides deterministic discretization resolvers (`computeDateBucket`, `computeSteppedBucket`, `computeTierBucket`) and query candidate expansion (`resolveBucketsForRange`).
   - Implemented in `CSearchIndex` for `CFlatClientDataProvider` and `CTreeClientDataProvider`.
   - Executes a two-stage filtering pipeline:
     - **Stage 1 (Coarse In-Memory Filtering)**: Eliminates records outside candidate buckets.
     - **Stage 2 (Fine-Grained Verification)**: Lazily decrypts the active page slice and verifies exact criteria (`row.salary >= 82500`) via `verifyDecryptedRows()`.

3. **`TASK-032` (Server-Side Persistence Query Rewriting Middleware)**:
   - Translates high-level Katlux `IDataFilter` ASTs into indexed database query structures targeting persistence columns (`name_bidx`, `name_trigrams`, `salary_bucket`).
   - Leverages the mathematical bucket intervals established in `TASK-031` (`resolveBucketsForRange`) to rewrite range queries into SQL-compatible `IN ('75k-100k', ...)` or bucket containment filters without exposing the database to plaintext values.
   - Preserves compound logic (`AND`, `OR`, `NAND`, `NOR`) without ORM lock-in.

---

## 1. Context & Motivation

Filtering on AES-GCM encrypted fields is currently unsupported in `@katlux/providers` because randomized Initialization Vectors (IVs) make ciphertext non-deterministic and non-comparable across records.

This RFC evaluates candidate cryptographic approaches to enable query filtering and search operations without compromising encryption security guarantees.

---

## 2. Candidate Approaches

### 2.1. Exact Match (`==`) and Set Membership (`in`) Filters
- **Mechanism**: Compute and store a HMAC-SHA256 **blind index token** alongside each encrypted field:
  ```
  name_token = HMAC(normalize(name), hmacKey)
  ```
- **Query Resolution**: The query engine computes the HMAC token of the filter value and compares tokens rather than raw ciphertext.
- **Key Separation**: The HMAC key is strictly isolated from the AES encryption key.
- **Negation (`!=`)**: Derived directly from the blind index (`token != HMAC(value, hmacKey)`).

### 2.2. Substring & Prefix Search (`contains`)
- **Mechanism**: Store a **deterministic trigram token set** (a `Set` / array of HMAC-SHA256 hashed 3-character slices with cryptographic domain separation `field:tri:trigram`) alongside the encrypted field.
- **Query Resolution**: The search term is sliced into 3-character trigrams, and each trigram token must be contained within the row's trigram token set. Short queries (< 3 chars) pass candidate rows through to the post-decryption verification stage.
- **Trade-off**: Zero false-positives at the index layer, deterministic exact substring matching without probabilistically lossy Bloom filter sizing.

### 2.3. Range Queries (`<`, `<=`, `>`, `>=`) on Numeric & Date Fields
- **Order-Preserving Encryption (OPE)**:
  - Cryptographically complex with known security trade-offs (leakage of ordering).
- **Plaintext Shadow Bucketing (Recommended)**:
  - Store a coarse bucketed plaintext shadow value (e.g. year/quarter instead of exact timestamp, or salary tier instead of exact cents).
  - Coarse range filtering is executed on the shadow bucket, followed by lazy client-side page decryption for fine-grained filtering.

---

## 3. Implementation Layering

### Client-Side Providers (`CFlatClientDataProvider`, `CTreeClientDataProvider`)
Index tokens and trigram token sets are computed during `setData()` ingest and stored in an in-memory index structure parallel to `allData`. The filtering engine consults this index before projecting slices.

### Server-Side Providers (`CAPIFlatServerDataProvider`, `CAPITreeServerDataProvider`)
The server holds the HMAC key, stores the token/trigram columns in the persistence datatable storage, and rewrites incoming `IDataFilter` queries against token columns before executing backend persistence queries. A server middleware layer performs the token rewrite.
