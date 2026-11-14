# BUG-082: Server Data Providers: Missing Client Post-Decryption Verification for Trigram Candidate Filters (False Positive Leakage)

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P0` (Data Query Correctness & Information Leakage Defect) |
| **Package** | `@katlux/providers` |
| **Subsystem** | Server Data Providers (`CAPIFlatServerDataProvider`, `CFlatServerDataProvider`, `CAPITreeServerDataProvider`, `CTreeServerDataProvider`) |
| **Affected Files** | `packages/katlux-providers/services/DataProvider/CAPIFlatServerDataProvider.ts`<br>`packages/katlux-providers/services/DataProvider/CFlatServerDataProvider.ts`<br>`packages/katlux-providers/services/DataProvider/CAPITreeServerDataProvider.ts`<br>`packages/katlux-providers/services/DataProvider/CTreeServerDataProvider.ts`<br>`packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External audit of searchable encryption across data provider architectures revealed a fundamental divergence between client-side and server-side query processing:

1. **Trigram Blind Index Matching is an Over-Approximation**:
   - In searchable encryption, substring searches are decomposed into 3-character tokens (trigrams) and hashed via HMAC into blind index tokens (`rewriteEncryptedFilters.ts:219-260`).
   - The database server queries encrypted rows using these blind index tokens (`trigramColumn Contains [tokenCandidates]`).
   - Because hashes of 3-character slices do not preserve sequence ordering or inter-word boundaries, database matches represent a **candidate superset** that inevitably contains **false positives** (e.g. searching for `"katlux"` matches any record that happens to contain the trigrams `"kat"`, `"atl"`, `"tlu"`, `"lux"` in different positions or words).

2. **Client Providers Post-Verify Decrypted Plaintext, Server Providers Omit It**:
   - In client-side providers (`CFlatClientDataProvider` / `CSearchIndex.ts:819-878`), after candidate records are identified, the provider decrypts each candidate row and performs an in-memory post-filter verification (`verifyDecryptedRows`) using the true query string against the decrypted plaintext. Non-matching candidates are cleanly pruned.
   - In server providers (`CAPIFlatServerDataProvider`, `CFlatServerDataProvider`, `CAPITreeServerDataProvider`, `CTreeServerDataProvider`), the server cannot perform plaintext verification because the data is encrypted at rest and in transit.
   - However, when the server returns candidate encrypted rows and the client provider decrypts them, the server provider **never verifies the decrypted plaintext against the active filter**!
   - The decrypted candidate rows (including false positive matches) are placed directly into `_pageData` / `_allData` and rendered in the user interface.

3. **Consequences**:
   - Users searching for a sensitive substring in server-paginated tables see unrelated records that happen to share trigram hashes.
   - Row count (`rowCount`) and pagination indicators reflect the dirty candidate superset rather than true matching records.

---

## 2. Root Cause Analysis

- **Asymmetric Filter Architecture**:
  - `CSearchIndex` was designed specifically for client-side datasets where indexing and verification occur within the same class.
  - Server providers assumed that the database query filter was exact, failing to account for the probabilistic nature of encrypted blind-index candidate searches.

---

## 3. Required Remediation

1. **Implement Client Post-Decryption Candidate Filter in Server Providers**:
   - In `CAPIFlatServerDataProvider`, `CFlatServerDataProvider`, `CAPITreeServerDataProvider`, and `CTreeServerDataProvider`:
     - After decrypting a batch or page of records received from the server, inspect active filters.
     - If the active filter includes encrypted fields or trigram substring searches, execute a post-decryption evaluation using `filterLogic` / `verifyDecryptedRows` to discard false positive rows.
2. **Handle Pagination with Candidate Pruning**:
   - When candidate rows are pruned on the client, server providers must coordinate with pagination or provide an over-fetch buffer to ensure pages are not under-filled.
   - For infinite/virtual scrolling, pruned candidates must not leave empty slots or corrupt window offsets.
3. **Add Verification Telemetry**:
   - Log debug telemetry when candidate pruning discards false positives from server responses to aid in tuning blind index configuration.

---

## 4. Acceptance Criteria

- [x] Searching with substring/trigram filters on server data providers never displays false positive records in the rendered table or tree.
- [x] Post-decryption verification in server providers properly prunes candidate rows that do not match the decrypted query string.
- [x] Pagination controls and page data accurately reflect true verified matches.
- [x] Unit tests in `packages/katlux-providers` verify that false positive candidate rows returned by a mock server are filtered out after client-side decryption.

