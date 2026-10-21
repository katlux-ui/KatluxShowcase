# [TASK-032] Server-Side Data Providers Encrypted Query Rewriting Middleware

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` / `CAPIFlatServerDataProvider`, `CAPITreeServerDataProvider`, Server Middleware
- **Related RFC**: `[RFC-001]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/RFC-001-encrypted-search-and-filtering.md)
- **Assignee**: Unassigned

---

## Description

Implement an automated server-side query rewriting middleware layer for `CAPIFlatServerDataProvider` and `CAPITreeServerDataProvider`.

When server-side datatables send filter requests (exact match `==`, set membership `in`, substring `contains`, and range queries `<`, `<=`, `>`, `>=`), the server middleware automatically translates high-level column filters on sensitive fields into persistence query clauses targeting indexed persistence columns (deterministic HMAC blind index tokens, inverted trigram token arrays, and shadow buckets).

The backend persistence queries retrieve matching encrypted envelopes (`__encrypted: true, ciphertext, iv, tag`), and the server endpoint returns the paginated encrypted rows over the wire. The client-side provider (`CAPIFlatServerDataProvider`) executes lazy row decryption on arrival (`decryptPageRows()`) to render decrypted records seamlessly in `KDatatable`.

---

## Acceptance Criteria

- [ ] **Server Query Rewriter Utility (`rewriteEncryptedFilters`)**:
  - Implement reusable server middleware helper in `@katlux/providers`:
    ```ts
    export function rewriteEncryptedFilters(
      filters: IDataFilter[],
      options: IEncryptedFilterRewriteOptions
    ): IRewrittenPersistenceQuery
    ```
  - **Exact Match (`==`, `!=`, `in`)**:
    - Translates filter target to blind index column (e.g. `name` -> `name_bidx`).
    - Computes deterministic HMAC-SHA256 token using server HMAC key.
    - Generates equality clause: `name_bidx = ?` or `name_bidx IN (...)`.
  - **Substring Search (`contains`)**:
    - Translates filter target to trigram array column (e.g. `name` -> `name_trigrams`).
    - Extracts 3-character slices from search query and hashes each trigram.
    - Generates array containment clause: `name_trigrams CONTAINS ?` (or persistence inverted index containment).
  - **Range Filtering (`<`, `<=`, `>`, `>=`)**:
    - Translates filter target to shadow bucket column (e.g. `salary` -> `salary_bucket`).
    - Generates bucket membership clause: `salary_bucket IN (...)`.
  - **Compound Query Combination**:
    - Seamlessly combines unencrypted persistence columns (e.g. `department = 'Security'`, `status = 'Active'`) with encrypted index clauses using standard `AND`/`OR` conjunctions.
- [ ] **Stateless Edge & Serverless Support**:
  - Zero server session cache dependency: works natively in stateless environments (Cloudflare Workers, serverless functions, Node HTTP).
  - Domain separation between persistence data keys and blind index HMAC keys.
- [ ] **Client Provider Contract Synchronization**:
  - `CAPIFlatServerDataProvider` and `CAPITreeServerDataProvider` send standard filter descriptors without needing custom manual query formatting.
  - Returns encrypted envelopes with total count and paginated page slices.
  - Client provider transparently decrypts received page rows on arrival via `decryptPageRows()` before updating datatable display rows.
- [ ] **Automated Test Suite**:
  - Create `packages/katlux-providers/services/DataProvider/task-032-server-encrypted-middleware.spec.ts`.
  - Verify exact match rewriting, substring trigram containment rewriting, range bucket rewriting, compound filter conjunctions, and integration with `CAPIFlatServerDataProvider`.
- [ ] **Documentation**:
  - Update `RFC-001-encrypted-search-and-filtering.md` marking server middleware complete.
  - Update Katlux provider skill files (`CAPIFlatServerDataProvider.md`, `encryption.md`) and MCP encryption tools.

---

## Technical Notes

- Strict key isolation: The server holding HMAC indexing keys never needs access to user private keys when zero-knowledge decryption is enforced at the client.
- Inverted index query syntax: Abstract persistence query clauses so that different persistence storage drivers can format containment operators cleanly.

---

## Verification

- Command: `npx vitest run packages/katlux-providers/services/DataProvider/task-032-server-encrypted-middleware.spec.ts`
- Showcase endpoint: `apps/showcase/server/api/encryptedDataList.get.ts`
