# Katlux Encryption Architecture: Searchable Encryption, Threat Model & Field Suitability

> Part of the Katlux Cryptographic Architecture (`@katlux/providers`).
> See [encryption.md](encryption.md) for the master index.
> Related: [encryption-field-level.md](encryption-field-level.md) · [encryption-threat-model.md](encryption-threat-model.md) · [encryption-wire-format.md](encryption-wire-format.md) (cross-language `lp1` framing, raw 32-byte vs PBKDF2->HKDF HMAC key derivation, and external writer recipe)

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
   - **Explicit Field Opt-In (`blindIndexFields`)**: Configure `blindIndexFields` on `IProviderEncryptionOptions` (as a `string[]` backed by `hmacKey` or a per-field keyring map) or `ISearchIndexOptions`. Providing `hmacKey` or `searchIndex: true` alone **never** auto-indexes every field in `encryption.fields` — unindexed encrypted fields remain pure randomized AEAD ciphertext with zero companion search tokens and zero HMAC/trigram derivation overhead.
   - **Controlled Leak**: Deterministic equality preserves frequency distribution. Under GDPR Art. 4(5)/Art. 32 and EDPB guidance, `*_bidx` tokens are **pseudonymised personal data** (not anonymised) because the controller/clients hold `hmacKey`.
   - **Security Warning**:
     > [!CAUTION]
     > **Never blind-index low-cardinality fields or structured/bounded identifiers.** If applied to status, boolean, gender, or small enums, an attacker can recover plaintexts via frequency analysis without having the HMAC key. Similarly, **national IDs, document numbers, SSNs, tax IDs, and phone numbers** have predictable formats and bounded keyspaces and are **not** high-entropy/safe for blind indexing (vulnerable to offline enumeration). Apply blind indexing strictly to genuinely high-entropy unique identifiers (e.g. `email`, random `uuid`, cryptographic tokens).
2. **`trigrams` (`_trigrams`) [Toggle 2 - Opt-In]**:
   - **Enables**: Substring search (`contains`, `like`, scalar `in`/`nin`) for terms whose **post-normalization** length meets `minSearchLength` (default `3`, effective floor `3`).
   - **Explicit Field Opt-In (`trigramFields`)**: Configure `trigramFields` on `IProviderEncryptionOptions` (as a `string[]` backed by `hmacKey` or a per-field keyring map) or `ISearchIndexOptions`. Fields opted only into `blindIndexFields` never emit trigram tokens, and fields omitted from both lists remain pure randomized AEAD ciphertext.
   - **Controlled Leak**: Substring overlap patterns, approximate string length, and per-row character co-occurrence graphs — enabling statistical reconstruction against auxiliary population datasets (e.g., employee or voter directories) from a leaked database dump even **without** `hmacKey`.
   - **Security Warning**:
     > [!CAUTION]
     > **GDPR Article 9 Prohibition**: **Never enable `trigramFields` on GDPR Art. 9 special-category data** (medical/health records, biometric/genetic data, political opinions, religious beliefs, trade-union membership, sexual orientation, or criminal records) — store Art. 9 fields as pure unindexed **AES-256-GCM** envelope ciphertext. Do not enable trigrams on confidential tokens, passwords, or short secrets. `minSearchLength` is enforced **after normalization** (NFKC, trimming, case/locale folding, `asciiFold`, and custom `normalizer`) with a floor of `3`: terms at or above the limit (including exactly 3 normalized chars) run trigram matching; terms below the limit throw `ERR_TRIGRAM_QUERY_TOO_SHORT` in `rewriteEncryptedFilters` (server) and defer to Stage-2 post-decryption verification in `CSearchIndex` (client).
3. **`rangeBuckets` (`_bucket`) [Toggle 3 - Opt-In Deterministic Shadow-Bucket Range Index]**:
   - **Enables**: Range operators (`<`, `<=`, `>`, `>=`, `between`) and coarse bucket sorting.
   - **Controlled Leak**: **Not IND-CPA / Not Zero-Leakage.** Deterministic bucket tokens reveal record value frequency distributions, bucket ordering relations, and distribution profiles (coarse Order-Preserving Encryption equivalence) in companion persistence columns.
   - **Fail-Closed Explicit Sensitivity Classification, Universal Safe Defaults & Sensitive-Field Block (`ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD`, `ERR_RANGE_BUCKET_SENSITIVE_FIELD`, `ERR_BUCKET_STEP_TOO_NARROW`)**:
     - **Fail-Closed Explicit Classification (`requireClassification: true` default)**: Every range-bucketed field MUST declare an explicit `sensitivity` classification — `'standard'` as a conscious choice for non-sensitive fields, or a sensitive class (`'financial' | 'identifier' | 'creditScore' | 'age' | 'sensitiveDate'`) — via `config.sensitivity`, `options.sensitivity`, or `rangeBucketPolicy.fieldPolicies`. Unclassified fields (regardless of language, e.g., `tckn`, `maas`, `dogum_tarihi`, `price`, `score`, or unnamed direct `compute*Bucket` calls) fail closed with `ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD`. For temporary legacy migration only, opt out with `rangeBucketPolicy: { requireClassification: false }` (or `{ requireClassification: false }` on direct calls), which emits a deprecation warning while keeping universal floors and keyword heuristics active.
     - **Universal Language-Independent Defaults**: `RANGE_BUCKET_POLICY` (`rangeBucketPolicy`) enforces `requireClassification: true`, `DEFAULT_MIN_BUCKET_STEP = 100` (tighten-only; `minStep`/`minBucketWidth` cannot weaken the floor without `allowNarrowStep: true`), `DEFAULT_MAX_BUCKET_COUNT = 200` across bounded numeric domains, open-ended stepped domains (enforced across observed indexed buckets in `CSearchIndex` and resolved/known buckets in `resolveBucketsForRange` / `rewriteEncryptedFilters` unless `allowNarrowStep: true`), and tier lists, and `DEFAULT_ALLOWED_DATE_GRANULARITIES = ['year', 'quarter', 'month']` across **all** range-bucketed fields regardless of field naming or locale. Non-finite tier thresholds (`NaN`, `Infinity`, `-Infinity`, or non-numbers) throw `ERR_BUCKET_INVALID_THRESHOLDS`. Day-precision (`'day'`) and week-precision (`'week'`) date buckets throw `ERR_BUCKET_STEP_TOO_NARROW` universally unless `allowNarrowGranularity: true` is explicitly opted in on that field.
     - **Schema-Driven Policy (`sensitivity`, `rangeBucketPolicy.fieldPolicies`) & Defense-in-Depth Escalation**: English keyword matching (`base_salary`, `birthday`, `birthDate`, `dob`, `salary`, `ssn`, etc.) acts **strictly as defense-in-depth escalation** — it can never satisfy classification on its own, and declaring `sensitivity: 'standard'` cannot downgrade a sensitive field. Sensitive fields throw `ERR_RANGE_BUCKET_SENSITIVE_FIELD` by default unless `allowSensitiveBucket: true` is explicitly configured, and enforce per-class floors (`10,000` for financial, `1,000,000` for identifier, `100` for creditScore, `10` for age, `'year'`/`'quarter'` for sensitive dates).
     - **Index-Time k-Anonymity Check (`rangeBucketPolicy.minBucketOccupancy`, `minBucketOccupancyAction`, `ERR_BUCKET_OCCUPANCY_TOO_LOW`)**: Optionally set `minBucketOccupancy` (finite integer `>= 1`, global or per-field in `fieldPolicies`) to bound row-isolation leakage across sparse regions at search-index build time (`CSearchIndex.indexRows(...)`, `CSearchIndex.validateBucketOccupancy()`, and `AEncryptedClientProvider` index builds). Runs deterministically in $O(F + B)$ time using bucket set sizes (independent of row count); empty datasets and omitted `minBucketOccupancy` pass cleanly. Violations warn by default (`minBucketOccupancyAction: 'warn'`) or throw `ERR_BUCKET_OCCUPANCY_TOO_LOW` (`minBucketOccupancyAction: 'throw'`); invalid policy values throw `ERR_BUCKET_OCCUPANCY_INVALID_CONFIG`.
   - **Sound-or-Throw Open-Ended Range Contract (`ERR_BUCKET_RANGE_UNBOUNDED`)**: Open-ended range queries (`>`, `>=`, `<`, `<=`) and bucket-universe negations (`!=`, `nin`) on `stepped` or `date` buckets require either `knownBuckets` or explicit domain bounds (`min`/`floor`, `max`/`ceiling`, `minDate`, `maxDate`), throwing `ERR_BUCKET_RANGE_UNBOUNDED` otherwise (no silent truncation).
   - **Security Warning ("Do Not Use" Sensitive Field Guidance)**:
     > [!CAUTION]
     > **GDPR Article 9 & Sensitive Field Prohibition**: **NEVER enable `rangeBuckets` on GDPR Art. 9 special-category data** (medical, biometric, political, religious, criminal records) — store Art. 9 fields as pure unindexed **AES-256-GCM**. Likewise, **DO NOT USE deterministic range buckets on high-sensitivity personal data** (`salary`, `age`, `birthDate`, `dob`, `creditScore`, `income`, `ssn`) unless explicitly authorized by compliance (`allowSensitiveBucket: true`) — distribution profiling and order inference attacks apply. Prefer keeping these columns as unindexed **AES-256-GCM** envelope ciphertext (filtered client-side after decryption), or restrict opt-in usage to broad tier bands (`$25,000+` salary bands) and `'year'`/`'quarter'` date granularity.
4. **`decryptedCache` [Toggle 4 - Opt-In Client & Component Memory]**:
   - **Enables**: Re-rendering and navigating back and forth across previously loaded pages or virtual scroll windows without re-running CPU-intensive WebCrypto AES decryption, plus local client-side filtering and sorting over encrypted fields. Synchronized across both client providers (`AEncryptedClientProvider._decryptedCache`) and virtualized UI components (`KDatatable`, `KDataIterator`, `KTree` via `useVirtualDataset`'s `deliveredRowsCache` and `deliveredIndexCache`). Bounded by a configurable LRU limit (`maxDecryptedCacheSize`, default `5000`); datasets larger than the cache bound automatically stream cache misses via chunked on-the-fly decryption without dropping rows or corrupting sort order, and `useVirtualDataset` protects currently visible / active-page rows from LRU eviction.
   - **Controlled Leak**: Up to `maxDecryptedCacheSize` decrypted rows are retained in client JavaScript memory (`CLruMap`/`WeakMap` and `deliveredRowsCache`) until page unmount or cache invalidation.
   - **Security Notice**: Disabled by default (`false`) so high-security terminals immediately evict previous-page and off-screen decrypted rows on pagination switches, virtual-scroll window shifts, and component unmount while keeping multi-page/virtual selection (`selectedRows`, `selectAll`, `unselectedRows`, `isRowSelected`) working accurately without retaining unselected off-screen rows in RAM.

---

### 2.1 Client-Side On-the-Fly Lazy Decryption & Verification Lifecycle

A common misconception is that client-side providers decrypt the entire dataset into memory. **They do not**:
1. **Bulk Ciphertext Storage**: The entire ingested dataset (`allData` / `_data`) remains 100% encrypted in browser memory (`__encrypted_payload__`).
2. **Bounded Chunked Indexing, HMAC Memoization & Compact Interning**:
   - `AEncryptedClientProvider` and `CSearchIndex.indexRows(...)` process row indexing in bounded chunks (default `100` rows per chunk with event-loop yields) rather than firing unbounded `Promise.all` across thousands of rows simultaneously.
   - `CSearchIndex` deduplicates repeated `(field, trigram)` and `(field, term)` HMAC-SHA256 derivations (including in-flight concurrent coalescing) via bounded LRU caches (`ISearchIndexOptions.maxTokenCacheSize`, default `16,384` per cache; `0` disables) and stores compact interned integer token IDs / sorted `Uint32Array` trigram IDs inside a row-keyed `WeakMap` instead of duplicating 64-character hex strings per row.
   - Calling `clearKeys()` immediately clears HMAC key material and purges all plaintext-keyed token memoization caches (blocking stale in-flight writes); `dispose()` additionally purges intern tables, range buckets, and index entries.
3. **Ciphertext Index Evaluation (Stage 1)**: When a user filters or searches, `CSearchIndex` (`packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts`) evaluates queries against the interned HMAC tokens and bucket tags—without decrypting unneeded rows.
4. **Stage-2 Verification Dispatch (`requiresPostVerification`)**:
   - **Exact Matches (`==`, `!=`, discrete array `in`)**: HMAC-SHA256 has zero false positives. Only the active `pageSize` page slice (`_rowMap.slice(startIndex, endIndex)`) is lazily decrypted.
   - **Fuzzy / Trigram Queries, Range Buckets, and Short Queries ($< \text{minSearchLength}$ normalized chars, default 3)**: `CSearchIndex` and `hasUnindexedEncryptedFilter` evaluate `minSearchLength` **after normalization** (clamped to an effective floor of `3` so 2-char queries never drop 4+ char rows via 3-gram mismatch). Terms at or above the limit (including exactly 3 normalized chars) prune non-matching rows via trigrams; shorter normalized terms stay Stage-1 candidates and are decrypted and verified using `verifyDecryptedRows(candidates, filter)` (or `verifyDecryptedRow` in `CTreeClientDataProvider`) to compute the exact `rowCount` and prevent under-filled or empty pages before pagination slicing.
5. **Tree Provider Verification**: In `CTreeClientDataProvider` (`packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts`), candidate matching nodes are decrypted, verified with `verifyDecryptedRow`, and the visible ancestor and descendant tree hierarchy is built strictly from verified nodes.
6. **Component & Provider Memory Cleanup**: Decrypted rows are rendered to `pageData` or the active virtual viewport. Across `AEncryptedClientProvider` and `useVirtualDataset` (`KDatatable`, `KDataIterator`, `KTree`), switching pages, shifting the virtual scroll window, or unmounting immediately evicts previous-page and off-screen decrypted rows from `deliveredRowsCache` and `deliveredIndexCache` unless `decryptedCache: true` is explicitly opted into (in which case both caches enforce the `maxDecryptedCacheSize` LRU bound while protecting visible rows). Multi-page and virtual selection (`selectedRows`, `selectAll`, `unselectedRows`, `isRowSelected`) remains accurate across transitions without retaining unselected off-screen decrypted rows in component RAM.

---

### 2.2 Server-Side Database Query Limitations

When querying encrypted persistence columns on the server (`CAPIFlatServerDataProvider`, `CAPITreeServerDataProvider`, `batchLoad: "onDemand"`):
- ❌ **No SQL `ORDER BY` on Unindexed Encrypted Columns (`ERR_ENCRYPTED_SORT_UNSUPPORTED`)**: AES-256-GCM ciphertext and HMAC digests (`_bidx`, `_trigrams`) are cryptographically randomized and cannot be ordered in SQL. `CAPIFlatServerDataProvider` and `CAPITreeServerDataProvider` fail closed with `ERR_ENCRYPTED_SORT_UNSUPPORTED` when sorting on unindexed encrypted fields (unless `allowPlaintextServerSort: true` is explicitly configured in non-strict mode), and automatically rewrite sorts on `rangeBuckets`-configured fields to their companion bucket column (`*_bucket`).
- ❌ **No Database Aggregations**: SQL `SUM(salary)`, `AVG(salary)`, `MIN(salary)` cannot be computed in the database on encrypted columns.
- ❌ **Substrings Below `minSearchLength` (Default 3, Post-Normalization)**: Substrings whose normalized length (after Unicode NFKC, trimming, case/locale/ASCII folding, and custom `normalizer`) is fewer than `Math.max(3, minSearchLength)` cannot be safely rewritten against a 3-gram index and are rejected with `ERR_TRIGRAM_QUERY_TOO_SHORT` (`prepareOutboundFilter` automatically forwards `encryption.minSearchLength`). Inputs at exactly the limit (e.g. 3 normalized characters, including inputs shorter than 3 raw characters that expand after normalization such as NFKC ligature `ﬃ` → `ffi`, full-width `ＡＢＣ` → `abc`, or `asciiFold` expanding `aß` → `ass`) are accepted and rewritten to trigram tokens; inputs that contract below the limit (e.g. whitespace-padded `'  ab  '`, combining marks `'e\u0301a'` / `'\u0130\u0307a'`, or punctuation stripped by a custom `normalizer`) are rejected.
- ⚠️ **Bounded Parallel Candidate Refills & Approximate Totals**: When server-side queries return candidate supersets (trigrams, range buckets, or bucketed/match-all negations), exact totals across all pages cannot be computed without decrypting every candidate row. `CFlatServerDataProvider` / `CAPIFlatServerDataProvider` and `CTreeServerDataProvider` / `CAPITreeServerDataProvider` cap total refill pages per fill via `maxCandidateRefillPages` (default: `3`, hard cap: `20`) and prefetch offset-based refill pages concurrently once `serverRowCount` is known via `candidateRefillConcurrency` (default: `2`, hard cap: `10`; set to `1` for strictly sequential refills), keeping the exact same rewritten filters, tokens, sort order, and page parameters sent to the server. Cold-start requests fetch page 1 alone first so small or high-selectivity queries avoid speculative extra requests; results commit strictly in ascending page order with atomic rollback on error or abort, and expose upper-bound total semantics through `isRowCountApproximate` and `rowCountMeta` (`accuracy: 'approximate' | 'exact'`, `verifiedCount`, `upperBound`, `hasMore`, `refillCapped`, `refillPagesFetched`) until the candidate stream is exhausted. Parallel refill reduces **wall-clock latency** (fewer sequential round trips), **not** the number of rows scanned, decrypted, or transferred.
- 🔒 **Default `POST` JSON-Body Transport for Encrypted Queries**: Whenever an outbound active filter or sort list references an encrypted/search-indexed field, `CAPIFlatServerDataProvider` and `CAPITreeServerDataProvider` automatically transmit the entire query payload (`pageNumber`, `pageSize`, `filter`, `sortList`, and tree params) in a `POST` JSON request body (`isQuery: true`) to `queryUrl || apiUrl`, never in the URL. This prevents blind-index tokens, trigram arrays, range-bucket labels, and bucket sort metadata from leaking into HTTP access logs, proxy logs, browser history, and `Referer` headers, and avoids `HTTP 414 URI Too Long` failures on large `in` queries (e.g. 120+ tokens producing >8 KB URLs), while preserving deterministic cache keys, deduplication, and `bindRequestContextAad` support. Plain non-encrypted queries keep `GET` by default unless `queryMethod: 'POST'`, `filterTransport: 'body'`, or `filterTransport: 'auto'` (threshold `2048`) is configured. Configure `queryUrl` to avoid `POST` `create()` collisions on `apiUrl`; legacy GET-only backends may explicitly opt out with `filterTransport: 'query'` or `queryMethod: 'GET'`.

---

### 2.3 Negated-Search Performance Characteristics & Cost Model

> [!NOTE]
> **Documented Limitation of Zero-Knowledge Search**:
> Trigram substring indexes (`*_trigrams`) and range-bucket indexes (`*_bucket`) are **candidate supersets** — rows may share query trigrams or fall in the same coarse boundary bucket without matching the plaintext predicate, and `null`/missing values have no bucket. Negating a superset turns it into a subset and would silently drop valid rows. Consistent with client-side candidate-verification designs in comparable zero-knowledge search systems, Katlux does **not** perform server-side exact negation on trigram or range-bucket columns.

#### Operator Behavior: Match-All Fallback vs. Exact Negated Blind-Index Equality
- **Negated approximate filters (rewritten to match-all Stage-1 filter `{ operator: 'and', field: [], active: true }`)**:
  - `not` over trigram substring (`contains`, `like`) or range-bucket (`<`, `<=`, `>`, `>=`, `between`) predicates, or bucket-only `==`/`in`.
  - Scalar `nin`/`notin` substring inputs on a trigram-indexed field.
  - `nor` and `nand` when any descendant is an approximate encrypted filter (De Morgan's Law rewrites `NOR(a, b)` → `AND(¬a, ¬b)` so match-all leaves drop while exact sibling clauses still execute on the server; `NAND(a, b)` → `OR(¬a, ¬b)` collapses the entire `OR` to match-all if any child falls back).
  - Unbounded bucket-only `!=`/`nin` without `knownBuckets` (when `tier`, `knownBuckets`, or full bounds exist, bucket-only negation emits `IN <all buckets>`, which is still a candidate superset verified client-side).
- **What is and is not sent to the server**:
  - *Not sent* for the negated approximate clause: no plaintext value, no search term, no trigram hashes, and no range-bucket tokens.
  - *Sent*: the match-all AST node (plus any exact sibling clauses in an `AND`/`NOR` tree), pagination parameters, and allowed sort clauses — over default `POST` JSON-body transport.
- **Exact negated blind-index equality (no match-all fallback or refill cost)**:
  - On a blind-index (`*_bidx`) field, `!=`, `ne`, or `nin` with `Array`/`Set` input (and `not` over `==`/`in` with `Array`/`Set` input) expands to an exact server-side `NotIn` over deterministic HMAC-SHA256 tokens across all `active` and `search-only` keyring KIDs.
  - It does **not** trigger match-all scanning or candidate refills (unless `null` is present in the filter or a string normalizes below `minSearchLength`, which activates post-decryption verification for safety).

#### Scan Cost Formula & Worked Example (`10,000,000`-row table, `pageSize = 50`)
Expected rows scanned per page is approximately `pageSize / p`, where `p` is the fraction of server-returned rows that pass the negated filter. Cost depends on **how common the negated term is**, **not on total table size** (assuming efficient server pagination):

| Scenario (`10,000,000` rows, `pageSize = 50`) | Negated Term Frequency | Pass Rate (`p`) | Expected Rows Scanned / Page | Outcome with Default `maxCandidateRefillPages = 3` (150 rows max) |
| :--- | :--- | :--- | :--- | :--- |
| **Rare negated term** | 1% contain term | `0.99` | ~51 rows (~1–2 server pages) | Full 50-row page; behaves nearly like normal paging. |
| **Common negated term** | 50% contain term | `0.50` | ~100 rows (~2 server pages) | Usually fills 50 rows within the 3-page budget. |
| **Very common negated term** | 95% contain term | `0.05` | ~1,000 rows (~20 server pages) | Hits default 3-page cap (150 scanned) → **short page** (~7–8 rows); hard cap `20` scans 1,000 rows/page. |
| **Ubiquitous negated term** | 99.5% contain term | `0.005` | ~10,000 rows (~200 server pages) | Hits both default (`3`) and hard cap (`20`) → severely short or empty pages. |

#### Result, Pagination & Refill Limits
- **Short pages**: Refilling stops once `maxCandidateRefillPages` is hit (default `3`, hard cap `20`); under-filled pages return with `rowCountMeta.refillCapped = true` and `rowCountMeta.hasMore = true`.
- **Approximate totals**: `rowCount` is an upper-bound approximation (`isRowCountApproximate = true`, `rowCountMeta.accuracy = 'approximate'`) until the candidate stream is exhausted.
- **Deep-page jumps**: Jumping directly to deep pages is unavailable or approximate because verified match positions in skipped candidate pages are unknown.
- **`fetchAll()` caps**: `CTreeServerDataProvider` / `CAPITreeServerDataProvider` cap encrypted candidate-verification `fetchAll()` scans at `MAX_FETCH_ALL_CANDIDATE_PAGES = 100` server pages. `CFlatServerDataProvider` / `CAPIFlatServerDataProvider` send a single unpaginated `pageSize: 0` request (`sideChannel: true`), so backends serving multi-million-row tables should enforce row limits.
- **Parallel refill reduces latency, not work**: `candidateRefillConcurrency` (default `2`, hard cap `10`; `1` = strictly sequential) prefetches follow-up refill waves concurrently once `serverRowCount` is known, reducing wall-clock latency (fewer sequential round trips), **not** the number of rows scanned, transferred, or decrypted.

#### Do / Don't Mitigations
- **Do**: Combine negated approximate clauses with a positive, server-evaluable `AND` clause (tenant ID, date range, status, or exact blind-index equality) so the server narrows the scan first.
- **Do**: Prefer server data providers backed by keyset (cursor) pagination in your backend handler for large tables (avoiding deep SQL `OFFSET` scans).
- **Do**: Use a sensible `minSearchLength` (≥ `3` post-normalization; higher such as `4`–`5` for noisy text).
- **Do**: Keep `decryptOnSSR: false` (default) and avoid running encrypted candidate-verification searches during SSR unless explicitly intended.
- **Don't**: Run standalone negated searches on very common terms across large tables.
- **Don't**: Expect exact totals, exact deep-page jumps, or unbounded `fetchAll()` under active negated approximate filters.
- **Don't**: Claim server-side exact negation on trigram or range-bucket columns.

---

## 3. Field Suitability Matrix ("Hangi Alanlar İçin?")

Selecting an appropriate cryptographic representation for application fields requires balancing query utility against privacy exposure:

| Storage / Query Strategy | Suitable Fields / Data Types | Required Entropy | Supported Query Capabilities | Information Leakage & Cryptographic Tradeoffs | Recommended Best Practice |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Plaintext / Unencrypted** | Public IDs, system timestamps, foreign keys, non-sensitive categories (e.g. `id`, `created_at`, `status`, `role`) | Public / Any | Full SQL & AST query expressions (`=`, `!=`, `<`, `>`, `LIKE`, `IN`, Sorting, Grouping) | Zero confidentiality. Visible to storage admins, database dumps, and query logs. | **Use for operational metadata & relations**. Do not encrypt fields required for high-throughput relational joins or non-sensitive filters. |
| **Standard AES-256-GCM Envelope Encryption** | Highly sensitive PII, passwords, private keys, medical notes, credit card CVVs, national IDs / document numbers / SSNs / tax IDs, phone numbers, rich text payloads | High or Low | None (direct ciphertext storage only; decrypted in client memory or authorized application layer) | Zero index leakage. Randomized IV/nonce ensures identical plaintexts yield completely different ciphertexts. Immune to frequency analysis and enumeration. | **Gold standard for confidential data**. Use whenever fields do not require server-side filtering, searching, or indexing. |
| **Blind Index Equality Token (HMAC-SHA256)** | High-entropy, unguessable identifiers: `email`, random `uuid`, `external_token_id` | **High Entropy Only** | Exact match (`==`, `!=`, `IN`, `NOT IN`) via B-Tree index on `*_bidx` column | Deterministic token preserves equality and frequency distributions. Duplicates and recurring values are observable. | **Use strictly for exact lookups of high-entropy identifiers**. Always use a dedicated HMAC key separated from the DEK. Never apply to low-cardinality fields or structured/bounded IDs (national IDs, document numbers, SSNs, tax IDs, phone numbers) due to offline enumeration risk. |
| **Trigram Substring Search** | Long, high-entropy non-Art. 9 textual strings requiring substring/contains queries: `full_name`, `address_line`, `company_name` | **High to Medium Entropy (No Art. 9)** | Substring / Contains search via GIN inverted index (`@>` array containment) on `*_trigrams` | Leaks approximate string length and character co-occurrence graphs, enabling statistical reconstruction against auxiliary population datasets (e.g. employee or voter directories) from a leaked dump without `hmacKey`. | **Prohibited on GDPR Art. 9 special-category data** (use pure unindexed `AES-256-GCM`). Enforce 3+ character minimum query length in client UI and never apply to small discrete enums. |
| **Deterministic Shadow-Bucket Range Index** | Coarse non-sensitive dates (`created_at` by year/quarter), non-PII amounts/counters, or compliance-approved broad bands | Low to Medium (No Art. 9) | Range queries (`>`, `<`, `>=`, `<=`, `BETWEEN`) on discretized bucket keys | **Not IND-CPA / not zero-leakage.** Reveals bucket membership frequency, bucket order relations, and value distribution profiles (coarse OPE-equivalent leakage). | **Prohibited on GDPR Art. 9 special-category data** and blocked by default on sensitive PII (`ERR_RANGE_BUCKET_SENSITIVE_FIELD` on `salary`, `age`, `birthDate`, `dob`, `creditScore`, `ssn`). Leave sensitive attributes unindexed (`AES-256-GCM`) or require explicit `allowSensitiveBucket: true` + per-class floors; supply `knownBuckets` or domain bounds (`min`/`max`, `minDate`/`maxDate`) for open-ended queries (`ERR_BUCKET_RANGE_UNBOUNDED`). |

### 3.1 Client-Held `hmacKey` Oracle, Web-Origin JS Integrity & GDPR Posture
- **Multi-User Client-Held `hmacKey` Oracle Boundary**: In client-side zero-knowledge search (`rewriteEncryptedFilters` / `CSearchIndex`), every authorized tenant user's browser session holds or can invoke `hmacKey` as an HMAC query oracle. A malicious/compromised tenant user who also obtains ciphertext/index/API access can test candidate plaintexts across rows sharing that tenant `hmacKey`. Even with `extractable: false` `CryptoKey`s, an active XSS payload can invoke `crypto.subtle.sign` / `rewriteEncryptedFilters` as a live oracle during the active session. Browser E2EE also depends on web-origin JS bundle integrity (mitigate with strict CSP, SRI, audited releases, or native clients).
- **GDPR Mapping Summary** (full matrix in [encryption-threat-model.md](encryption-threat-model.md)):
  - **Art. 32**: Unindexed `AES-256-GCM` is strong authenticated encryption (mandatory for Art. 9); `*_bidx`, `*_trigrams`, and `*_bucket` tokens are **pseudonymisation (Art. 4(5)), NOT anonymisation** under EDPB guidance, and remain regulated personal data.
  - **Art. 34(3)(a)**: Unindexed `AES-256-GCM` with keys outside the breached server provides the strongest unintelligibility posture for breach-notification safe harbor (Art. 33 authority assessment still applies); search-index leakage weakens safe-harbor claims on sensitive/Art. 9 fields.
  - **Art. 17**: Per-tenant/per-subject ADEKs wrapped via `CKeyManager` (`generateAccountDataKey`, `wrapAccountKeyForUser`) enable **crypto-shredding** of immutable backups by destroying all wrapped ADEK copies (and associated `hmacKey`s).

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
  { operator: EDataFilterOperator.GreaterThanOrEqual, field: { orderTotal: 82000 }, active: true }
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
    // Open-ended >= without knownBuckets requires explicit max/ceiling (or tier config) + explicit sensitivity
    orderTotal: { type: 'stepped', step: 25000, min: 0, max: 150000, sensitivity: 'standard' }
  }
})

// Output AST:
// [
//   { operator: EDataFilterOperator.In, field: { email_bidx: ['token_k2026...', 'token_k2025...'] }, active: true },
//   {
//     operator: EDataFilterOperator.Or,
//     field: [
//       { operator: 'contains', field: { name_trigrams: ['ele_k2026...', 'len_k2026...', 'ena_k2026...'] }, active: true },
//       { operator: 'contains', field: { name_trigrams: ['ele_k2025...', 'len_k2025...', 'ena_k2025...'] }, active: true }
//     ],
//     active: true
//   },
//   { operator: EDataFilterOperator.In, field: { orderTotal_bucket: ['75000-99999', '100000-124999', '125000-149999', '150000-174999'] }, active: true }
// ]
```

### Exact Write-Side Token Recipe (Write↔Query Parity)

Every writer (`CKeyManager.computeWriteBlindIndex`, `CSearchIndex`, `reencryptBatch`/`reencryptDataset`) MUST pass the exact same domain separation, normalization, and version options as `rewriteEncryptedFilters`:

```ts
import { CKeyManager, extractTrigrams, computeBlindIndexSchemeId } from '@katlux/providers'

const normalizeOpts = { locale: 'tr', asciiFold: false, normalizerId: 'default' } // must match rewriter!
const versionOpts = { version: 'v2', versionTag: true } // optional: emits `v2:<hex>`

// 1. Exact-match equality token (`_bidx`):
const emailBidx = await CKeyManager.computeWriteBlindIndex(user.email, blindIndexKeyring, {
  field: 'email',
  type: 'eq',
  ...normalizeOpts,
  ...versionOpts
})

// 2. Substring trigram tokens (`_trigrams`):
const nameTrigrams = await Promise.all(
  extractTrigrams(user.name, normalizeOpts).map(tri =>
    CKeyManager.computeWriteBlindIndex(tri, blindIndexKeyring, {
      field: 'name',
      type: 'tri',
      ...normalizeOpts,
      ...versionOpts
    })
  )
)

// 3. Persist scheme identifier to detect normalization/scope/framing drift:
const emailScheme = computeBlindIndexSchemeId(normalizeOpts) // e.g. 'lp1|scope=field-type|locale=tr|asciiFold=0|norm=default'
```

- **`kid` Framing Convention (Unified Across Writers & Rewriter)**: Neither writers (`computeWriteBlindIndex`, `reencryptField`, `CSearchIndex`) nor `rewriteEncryptedFilters` include `kid` in the HMAC input by default, because each `kid` in `IBlindIndexKeyring` already maps to a separate cryptographic HMAC key. Pass `kid` explicitly to `computeBlindIndex` only if multiple logical key IDs intentionally share the same raw HMAC key.
- **Query-Time Scheme & Version-Tag Verification (Fail-Closed)**:
  - Pass `expectedTokenScheme`, `persistedTokenScheme`, or `requireTokenScheme: true` to `rewriteEncryptedFilters` (top-level or per-field) and `IProviderEncryptionOptions`, or call `verifyRowBlindIndexScheme(row, field, opts)` / `assertValidBlindIndexSchemeId(scheme, expected)` directly when reading persisted rows.
  - `CSearchIndex` automatically verifies persisted `*_bidx_scheme` / `*_trigrams_scheme` metadata and inline `<tag>:<hex>` prefixes on pre-encrypted rows at query time (`evaluateField` / `createFilterEvaluator`), failing loudly with a coded error pointing to `reencryptDataset` instead of silently returning empty results:
    - `ERR_BIDX_SCHEME_MISSING`: Missing/empty scheme column on a legacy untagged row (or missing expected `versionTag:` prefix, or missing/empty `expectedTokenScheme` / `persistedTokenScheme` / `requireTokenScheme: true`). Temporary migration opt-out for `CSearchIndex` only: `allowUntaggedLegacyTokens: true`.
    - `ERR_BIDX_SCHEME_UNKNOWN`: Unrecognized/malformed scheme string or unsupported/legacy framing (e.g. `'legacy-unframed|...'`, `'lp2|...'`). Always fails closed, even when `allowUntaggedLegacyTokens: true`.
    - `ERR_BIDX_SCHEME_MISMATCH`: Valid `'lp1'` scheme or inline version tag that diverges from the active query configuration (e.g. `locale`, `asciiFold`, `normalizerId`, `scope`, or `versionTag`).
  - **Versioned Tokens & Multi-Version Querying**: Pass `version` + `versionTag` (and `previousVersions: ['v1', 'unversioned']` during rolling migrations) to `rewriteEncryptedFilters` (or `IProviderEncryptionOptions`) so queries match both newly migrated `v2:<hex>` rows and older rows.
- **Framing Evolution Policy**: While `'lp1'` is the sole supported framing, `options.framing` defaults to `'lp1'` when omitted and every re-indexed blind-index/trigram column persists its canonical `*_scheme` metadata (`persistScheme` defaults to `true` in `reencryptBatch` / `reencryptDataset`) without altering fixed-width 64-char hex token columns. Once a second framing protocol (e.g. `'lp2'`) is introduced, `framing` must become required (no silent default) or written directly into every stored token prefix alongside mandatory query-time verification.

### Open-Ended Range & Bucket Negation Behavior
- **Sound-or-Throw Open-Ended Ranges (`ERR_BUCKET_RANGE_UNBOUNDED`)**:
  - `tier` configs have finite bucket universes and always resolve without `knownBuckets`.
  - `stepped` and `date` configs resolve open-ended queries (`>`, `>=`, `<`, `<=`) against `knownBuckets` when provided, or require explicit domain bounds (`max`/`ceiling` for `>`/`>=`, `min`/`floor` for `<`/`<=` on `stepped`; `maxDate`/`minDate` on `date`). Unbounded open-ended queries throw `ERR_BUCKET_RANGE_UNBOUNDED` instead of silently truncating.
- **Bucket-Only `!=` and `nin` (Scalar & Array)**:
  - Because coarse buckets contain multiple plaintext values, `!=` and `nin` cannot exclude buckets safely. When `knownBuckets`, `tier`, or fully bounded (`min`+`max` / `minDate`+`maxDate`) config is present, `rewriteEncryptedFilters` emits `IN <all buckets>`; when unbounded without `knownBuckets`, it emits a no-op tautology (`{ operator: 'and', field: [], active: true }`) so it never produces `IN []`. See Section 2.3 for the full negated-search cost model, worked example, and mitigations (and note that negated blind-index equality on `*_bidx` with `Array`/`Set` input remains exact server-side `NotIn`).

### Safety Guards & Null Filter Semantics
- **Null Filter Rewriting (`== null`, `!= null`, `in`/`nin` with `null`)**: On blind-indexed (`_bidx`) and range-bucketed (`_bucket`) columns (including dual-indexed `blindIndex` + `trigrams` fields, direct-descriptor/shorthand forms, and compound `and`/`or`/`nand`/`nor`/`not` trees), `== null` / `in [null]` and `!= null` / `nin [null]` rewrite to explicit null equality/inequality (`{ operator: '==', field: { email_bidx: null } }` / `{ operator: '!=', field: { email_bidx: null } }`) instead of empty `IN []` / `NIN []` sets. Mixed sets (e.g. `in ['alice@example.com', null]`, `nin ['alice@example.com', null]`) expand to `OR(IN tokens, == null)` and `AND(NIN tokens, != null)` on blind indexes (and `OR(IN buckets, == null)` / `!= null` on range-bucket-only fields). Scalar `in null`/`undefined` and `nin null`/`undefined` match `filterLogic.compareIn` / `CSearchIndex` semantics (`in null` → match-none `{ operator: 'nand', field: [], active: true }`; `nin null` → match-all `{ operator: 'and', field: [], active: true }`). On trigram-only fields, `== null`/`!= null`/`in [null]`/`nin [null]` throw `ERR_BIDX_UNSUPPORTED_OPERATOR`, `contains null`/`like null` throw `ERR_TRIGRAM_QUERY_TOO_SHORT`, and negated `contains null`/`like null` emit match-all. Server providers enable post-decryption verification for null predicates. **Write path**: make `*_bidx` and `*_bucket` nullable whenever plaintext can be `null`; `reencryptBatch`/`reencryptDataset` write `null` to `*_bidx` for encrypted `null`/`undefined` envelopes (leaving `''` as `''`), whereas `encryptField(null)` passes `null` through unencrypted, `CKeyManager.computeWriteBlindIndex(null, ...)` returns `''`, and `computeRangeBucketUnchecked(null, ...)` returns `undefined` — direct persistence writers must map `null`/`undefined` plaintext to SQL `NULL` (and note SQL three-valued logic for non-null `NotIn` as well as `in ['', null]` if `''` is stored separately from `NULL`).
- **Server-Side Encrypted Sort Guard (`ERR_ENCRYPTED_SORT_UNSUPPORTED`)**: `prepareOutboundSortList` (used by `CAPIFlatServerDataProvider` and `CAPITreeServerDataProvider`) rejects sorts on unindexed, blind-indexed, or trigram-indexed encrypted fields instead of forwarding raw ciphertext sorts to the server, while rewriting `rangeBuckets`/`shadowBuckets` sorts to their companion bucket column.
- **Keyring Integrity Guard (`ERR_BIDX_KEYRING_INVALID`)**: Validates `blindIndexFields` and `trigramFields` keyrings (`activeKid` presence, single `'active'` key, and valid HMAC `CryptoKey` objects on every `'active'` and `'search-only'` entry) — missing keys never degrade into empty `contains []` queries.
- **Unsupported Operators Guard (`ERR_BIDX_UNSUPPORTED_OPERATOR`)**: Attempting range operations on a blind index column without shadow bucketing throws `ERR_BIDX_UNSUPPORTED_OPERATOR` to prevent unencrypted plaintext leakage.
- **Unbounded Range Guard (`ERR_BUCKET_RANGE_UNBOUNDED`)**: Open-ended range queries on `stepped` or `date` buckets without `knownBuckets` and without required domain bounds throw `ERR_BUCKET_RANGE_UNBOUNDED`.
- **Sensitive-Field & Per-Class Width Guards (`ERR_RANGE_BUCKET_SENSITIVE_FIELD`, `ERR_BUCKET_STEP_TOO_NARROW`)**: Sensitive fields (`salary`, `age`, `birthDate`, `dob`, `ssn`, `creditScore`, etc.) are rejected by default unless `allowSensitiveBucket: true` is passed, and per-class minimum floors (`RANGE_BUCKET_POLICY`) are enforced.
- **Short Query Guard (`ERR_TRIGRAM_QUERY_TOO_SHORT` & `minSearchLength`)**: Enforced **after normalization** (Unicode NFKC, trimming, case/locale/ASCII folding, and custom `normalizer`) across both index-build and query paths (`extractTrigrams`, `CSearchIndex`, `hasUnindexedEncryptedFilter`, `rewriteEncryptedFilters`, `shouldPostVerifyServerFilter`), with an effective floor of `3` (values `> 3` raise the threshold; values `< 3` clamp to `3` so 3-gram indexes never drop longer rows). Terms at exactly the limit (e.g. 3 normalized chars) run trigram matching; terms below the limit throw `ERR_TRIGRAM_QUERY_TOO_SHORT` on server query rewrites (`rewriteEncryptedFilters` / `prepareOutboundFilter`) and defer to Stage-2 post-decryption verification on client providers (`CSearchIndex`).
- **Candidate Token Cap (`maxCandidateTokens`)**: Protects against query explosion by limiting generated tokens (default: 500).
- **Edge / Serverless `kdfIterations` Limit**: `CKeyManager.deriveBlindIndexHmacKey` and `CSearchIndex` default to `600,000` PBKDF2 iterations for browser E2EE (enforcing `[1,000, maxAllowedIterations (1,000,000)]`, throwing `ERR_INSUFFICIENT_KDF_ITERATIONS` / `ERR_EXCESSIVE_KDF_ITERATIONS` outside that range). Edge runtimes such as **Cloudflare Workers** cap WebCrypto PBKDF2 at `100,000` iterations (`NotSupportedError`); pass `{ kdfIterations: 100_000 }` (matching between client and server if deriving from the same passphrase) or supply a pre-imported HMAC `CryptoKey`.

---

## 5. Persistence Schema & Query Execution

```sql
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    email_encrypted      JSONB NOT NULL,
    email_bidx           VARCHAR(96),          -- nullable when plaintext can be null; CHAR(64) for unversioned, VARCHAR(96) for tagged e.g. 'v2:<64-hex>'
    email_bidx_version   VARCHAR(32),          -- optional token version ('v2')
    email_bidx_scheme    VARCHAR(128),         -- optional scheme id from computeBlindIndexSchemeId()
    email_trigrams       TEXT[] NOT NULL,
    email_trigrams_version VARCHAR(32),
    email_trigrams_scheme  VARCHAR(128),
    status               VARCHAR(50) DEFAULT 'Active'
);

-- Fast B-Tree index for exact lookups:
CREATE INDEX idx_users_email_bidx ON users (email_bidx);

-- Inverted GIN index for substring containment:
CREATE INDEX idx_users_email_trigrams ON users USING GIN (email_trigrams);
```

Exact match query:
```sql
SELECT id, email_encrypted FROM users WHERE email_bidx = ANY($1::text[]);
```

Substring query:
```sql
-- Single active key & version:
SELECT id, email_encrypted FROM users WHERE email_trigrams @> $1::text[];

-- Multi-era keyring / multi-version (matches the rewritten OR AST across active + search-only kids & previousVersions):
SELECT id, email_encrypted FROM users
WHERE email_trigrams @> $1::text[]
   OR email_trigrams @> $2::text[];
```

### 5.1 Migration Path: Unframed, Unscoped & Unversioned Tokens (Lazy Re-Index)

When upgrading existing datasets that contain **legacy unframed tokens**, **legacy unscoped tokens**, or **unversioned tokens** (or after changing `locale`, `asciiFold`, or `normalizerId`):

1. **Zero-Downtime Query Compatibility During Rollout**:
   - **Unscoped tokens**: Set `allowLegacyUnscopedTokens: true` on `CSearchIndex` and/or `IEncryptedFilterRewriteOptions` during migration (keep `false` by default in steady state).
   - **Unversioned / prior-version tokens**: Set `version: 'v2', versionTag: true, previousVersions: ['v1', 'unversioned']` on `rewriteEncryptedFilters` so queries match both migrated (`v2:<hex>`) and legacy (`v1:<hex>` / `<hex>`) rows.
   - **Legacy unframed & untagged tokens**: Only length-prefixed `'lp1'` framing is supported (`ERR_BIDX_UNSUPPORTED_FRAMING` is thrown for `'legacy-unframed'` or any non-`'lp1'` framing in `computeBlindIndexSchemeId` / `computeBlindIndex` / `rewriteEncryptedFilters`). At query time, precomputed encrypted rows without a `*_scheme` column fail closed with `ERR_BIDX_SCHEME_MISSING`, rows with `'legacy-unframed|...'` or unknown framing fail with `ERR_BIDX_SCHEME_UNKNOWN`, and drifted `'lp1'` schemes fail with `ERR_BIDX_SCHEME_MISMATCH` — every error points to `reencryptDataset` (or `reencryptBatch`) so legacy datasets never silently return empty results.
2. **Mandatory Token Versioning & Default Scheme Persistence During Re-Indexing**:
   - **Required `tokenVersion` (`ERR_REINDEX_TOKEN_VERSION_REQUIRED`)**: Whenever blind-index (`blindIndex.fields`) or trigram (`trigramFields` / `blindIndex.trigramFields`) re-indexing is configured on `reencryptBatch` or `reencryptDataset`, an explicit non-empty `tokenVersion` (or `blindIndex.version`) MUST be supplied (cannot be omitted, empty, `'unversioned'`, non-finite, or contain `':'`).
   - **Default Scheme Persistence (`persistScheme: true`)**: `reencryptBatch` and `reencryptDataset` persist `${col}_scheme` (`computeBlindIndexSchemeId(...)`) by default whenever blind-index or trigram re-indexing is enabled (pass `persistScheme: false` explicitly only to opt out), and `isFieldBlindIndexStale` automatically flags untagged legacy rows as stale.
   - **Version Conflict Guard (`ERR_REINDEX_VERSION_CONFLICT`)**: Conflicting `tokenVersion` vs `blindIndex.version`, invalid `versionTag` strings, or listing the target `tokenVersion` inside `staleTokenVersions` are rejected fail-fast.
   - **Format-Change Version Bump Guard (`ERR_REINDEX_VERSION_BUMP_REQUIRED`)**: If a row has a persisted `*_scheme` column that differs from the target scheme (e.g., normalization, scope, or `legacy-unframed` -> `lp1` drift) while its `*_version` matches the target `tokenVersion`, re-indexing throws `ERR_REINDEX_VERSION_BUMP_REQUIRED` rather than silently invalidating older tokens. Bump `tokenVersion` (with `previousVersions` on queries during rollout), or pass `allowSameVersionReindex: true` only for intentional in-place repairs.
3. **Background or Lazy Re-Index via `reencryptDataset` (No AES Churn Required)**:
   `reencryptDataset` / `reencryptBatch` automatically detects stale `_version`, missing `versionTag:` prefixes, or drifted `_scheme` values (including persisted `'legacy-unframed|...'` schemes) even when `envelope.kid === targetKid` (recomputing only the blind-index columns without re-encrypting AES envelopes):

```ts
import { reencryptDataset } from '@katlux/providers'

await reencryptDataset({
  targetKid: 'aes-v2',
  keyring: { 'aes-v1': aesKeyV1, 'aes-v2': aesKeyV2 },
  encryptedFields: ['email', 'name'],
  trigramFields: ['name'],
  locale: 'tr',
  // Select only rows with missing/old token versions (or omit to auto-detect any version/scheme drift):
  staleTokenVersions: ['unversioned', 'v1'],
  blindIndex: {
    fields: ['email'],
    keyring: blindIndexKeyring,
    version: 'v2',
    versionTag: true,
    persistScheme: true // writes `${col}_scheme` using computeBlindIndexSchemeId()
  },
  // Opt out of field+type domain separation ONLY if targeting a legacy unscoped schema:
  // legacyUnscopedTokens: true,
  fetchBatch: (cursor, limit) => db.fetchStaleUsers(cursor, limit),
  updateRow: (id, patch, expectedVersion) => db.updateUserCas(id, patch, expectedVersion)
})
```

For **lazy on-read migration**, pass `[row]` to `reencryptBatch([row], { ...sameOptions })` when `isFieldBlindIndexStale(row, 'email', opts)` is true (or `row.email_bidx_version !== 'v2'`), persist `result.rows[0].patch`, and then remove `allowLegacyUnscopedTokens` / `previousVersions` once backfill completes.

---

## 6. Deterministic Shadow-Bucket Range Index Recipes & Security Disclaimer

> [!CAUTION]
> **Security Disclaimer, Explicit Classification & Sensitive Field Policy (`ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD`, `ERR_RANGE_BUCKET_SENSITIVE_FIELD`)**:
> `rangeBuckets` implements a **Deterministic Shadow-Bucket Range Index**, NOT a zero-leakage or IND-CPA scheme. Observers with access to persistence columns or queries can infer **value frequency distributions**, **bucket ordering relations**, and **empirical distribution profiles** across records.
> - **Fail-Closed Explicit Classification**: Every range-bucketed field must explicitly declare `sensitivity: 'standard'` (conscious choice for non-sensitive data) or a sensitive class (`'financial' | 'identifier' | 'creditScore' | 'age' | 'sensitiveDate'`) via `config.sensitivity`, `options.sensitivity`, or `rangeBucketPolicy.fieldPolicies`, or validation fails closed with `ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD` regardless of field language. Legacy configs can temporarily opt out with `rangeBucketPolicy: { requireClassification: false }` (emits a warning; universal floors and keyword heuristics remain enforced).
> - **Default Sensitive-Field Prohibition & Defense-in-Depth**: High-sensitivity classes (and English keyword defense-in-depth escalations such as `salary`, `income`, `compensation`, `netWorth`, `creditScore`, `ssn`, `age`, `birthDate`, `dateOfBirth`, `dob`, `birthday`) throw `ERR_RANGE_BUCKET_SENSITIVE_FIELD` by default unless `allowSensitiveBucket: true` is explicitly configured.
> - **Per-Class Minimum Width Floors (`RANGE_BUCKET_POLICY` / `ERR_BUCKET_STEP_TOO_NARROW`)**: Even with `allowSensitiveBucket: true`, per-class floors are enforced (`10,000` for financial, `1,000,000` for identifier, `100` for creditScore, `10` for age, `'year'`/`'quarter'` for sensitive dates; `DEFAULT_MIN_BUCKET_STEP = 100` for `'standard'` fields) unless `allowNarrowStep: true` / `allowNarrowGranularity: true` is also opted into.

To support coarse range filtering (`<`, `<=`, `>`, `>=`, `between`) on encrypted numeric or date columns under these constraints, configure `rangeBuckets` on non-sensitive fields with explicit `sensitivity: 'standard'` and explicit bounds (or `knownBuckets`):

```ts
import { CFlatClientDataProvider, EDataFilterOperator } from '@katlux/providers'

const provider = new CFlatClientDataProvider({
  idKey: 'id',
  pageSize: 10,
  encryption: {
    enabled: true,
    key: async () => await useAuth().getSessionKey(),
    fields: ['orderTotal', 'createdAt'],
    rangeBuckets: {
      // Broad tier bands for commercial order amounts (explicit sensitivity: 'standard')
      orderTotal: { type: 'tier', thresholds: [0, 25000, 50000, 75000, 100000, 250000], sensitivity: 'standard' },
      createdAt: { type: 'date', granularity: 'quarter', minDate: '2024-01-01', maxDate: '2027-12-31', sensitivity: 'standard' }
    }
  }
})

// Query: orderTotal >= 82000
// Stage 1 (Coarse Matching): CSearchIndex resolves eligible tier keys ('75000-99999', '100000-249999', '>=250000')
// Stage 2 (Fine-Grained Verification): Provider lazily decrypts the current page slice and eliminates false positives (e.g. 76k)
provider.setFilter({
  operator: EDataFilterOperator.GreaterThanOrEqual,
  field: { orderTotal: 82000 },
  active: true
})
```

If compliance explicitly permits coarse bucketing on a sensitive field (e.g. broad `$25,000+` compensation tiers or `'year'` birth dates), declare the sensitive class and opt in with `allowSensitiveBucket: true`:

```ts
rangeBuckets: {
  salary: { type: 'tier', thresholds: [0, 25000, 50000, 100000, 250000], sensitivity: 'financial', allowSensitiveBucket: true },
  birthDate: { type: 'date', granularity: 'year', sensitivity: 'sensitiveDate', allowSensitiveBucket: true, minDate: '1920-01-01', maxDate: '2026-12-31' }
}
```

### Supported Bucketing Strategies & Date Parsing Rules
- **Date Granularities**: `'year'` (`2026`), `'quarter'` (`2026-Q1`), `'month'` (`2026-03`), `'week'` (`2026-W08`), `'day'` (`2026-03-15`). Sensitive date fields (`birthDate`, `dateOfBirth`, `dob`) require `allowSensitiveBucket: true` and reject `'month'`, `'week'`, and `'day'` with `ERR_BUCKET_STEP_TOO_NARROW` unless `allowNarrowGranularity: true` is also set. Open-ended `>`/`>=` requires `maxDate` (or `knownBuckets`) and `<`/`<=` requires `minDate` (or `knownBuckets`), throwing `ERR_BUCKET_RANGE_UNBOUNDED` otherwise.
- **`parseDateValue` Timestamp Heuristic & UTC Anchoring**: Numeric timestamps with `|v| < 1e10` are treated as **Unix seconds** (covering ~1653..2286 in seconds, including negative pre-1970 seconds) and multiplied by `1000`; values with `|v| >= 1e10` are treated as **Unix milliseconds** (including negative pre-1973 ms timestamps such as `1960-01-01`: `-315619200000`). Timezone-naive ISO/SQL strings (`'2023-05-15'`, `'2023-05-15 00:30:00'`) are parsed deterministically as **UTC** so bucket keys do not shift across host timezones.
- **Stepped Numeric**: `{ type: 'stepped', step: 25000, min?: 0, max?: 250000, minStep?: number, allowNarrowStep?: boolean, allowSensitiveBucket?: boolean }` -> `'0-24999'`, `'25000-49999'`, `'75000-99999'`. Rejects widths below `DEFAULT_MIN_BUCKET_STEP` (`100`) or per-class floor with `ERR_BUCKET_STEP_TOO_NARROW`. Open-ended `>`/`>=` requires `max`/`ceiling` (or `knownBuckets`) and `<`/`<=` requires `min`/`floor` (or `knownBuckets`), throwing `ERR_BUCKET_RANGE_UNBOUNDED` otherwise.
- **Threshold / Tier Numeric (Recommended when coarse bands suffice)**: `{ type: 'tier', thresholds: [0, 25000, 50000, 100000, 250000] }` -> `'<0'`, `'0-24999'`, `'25000-49999'`, `'50000-99999'`, `'>=250000'`. Enforces minimum threshold gaps unless overridden and resolves open-ended ranges natively without `knownBuckets`.


