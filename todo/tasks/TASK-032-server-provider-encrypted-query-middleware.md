# [TASK-032] Server-Side Data Providers Encrypted Query Rewriting Middleware

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` / `CAPIFlatServerDataProvider`, `CAPITreeServerDataProvider`, Server Middleware
- **Related RFC**: `[RFC-001]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/RFC-001-encrypted-search-and-filtering.md)
- **Related Task**: `[TASK-031]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-031-encrypted-range-queries-shadow-bucketing.md)
- **Assignee**: Closed by AI Agent

---

## Relationship to RFC-001 & TASK-031

- **`RFC-001` (Master Architectural RFC)** defines the overall searchable encryption framework across `@katlux/providers`.
- **`TASK-031` (Underlying Primitives & Client Two-Stage Pipeline)** provides the discrete bucketing algorithms (`computeDateBucket`, `computeSteppedBucket`, `computeTierBucket`) and `resolveBucketsForRange()` candidate resolution.
- **`TASK-032` (Server-Side Persistence Middleware - This Task)** applies these primitives to incoming server requests. It integrates `resolveBucketsForRange` into `rewriteEncryptedFilters` to rewrite high-level range filters (`salary >= 82000`) into database `IDataFilter` queries (`salary_bucket in ['75000-99999', ...]`) so SQL/ORM backends query indexed columns without needing client plaintext.

---

## Description

Implement an automated server-side query rewriting middleware layer for `CAPIFlatServerDataProvider` and `CAPITreeServerDataProvider`.

When server-side datatables send filter requests (exact match `==`, set membership `in`, substring `contains`, and range queries `<`, `<=`, `>`, `>=`), the server middleware automatically translates high-level column filters on sensitive fields into persistence query clauses targeting indexed persistence columns (deterministic HMAC blind index tokens, inverted trigram token arrays, and shadow buckets).

The backend persistence queries retrieve matching encrypted envelopes (`__encrypted: true, ciphertext, iv, tag`), and the server endpoint returns the paginated encrypted rows over the wire. The client-side provider (`CAPIFlatServerDataProvider`) executes lazy row decryption on arrival (`decryptPageRows()`) to render decrypted records seamlessly in `KDatatable`.

---

## Acceptance Criteria

- [x] **Server Query Rewriter Utility (`rewriteEncryptedFilters`) (No ORM / Pure `IDataFilter`)**:
  - Implement reusable server middleware helper in `@katlux/providers` that operates strictly on Katlux filter structures (never generates SQL strings or acts as an ORM):
    ```ts
    export function rewriteEncryptedFilters(
      filters: IDataFilter | IDataFilter[],
      options: IEncryptedFilterRewriteOptions
    ): Promise<{ filters: IDataFilter | IDataFilter[]; totalCandidateTokens: number }>
    ```
  - **Exact Match (`==`, `!=`, `in`, `nin`)**:
    - Translates filter target to blind index column (e.g. `field: 'name_bidx'`).
    - Computes deterministic HMAC-SHA256 candidate tokens across active and search-only keys.
    - Emits rewritten `IDataFilter`: `{ field: 'name_bidx', operator: 'in', value: tokenCandidates }`.
  - **Substring Search (`contains`)**:
    - Translates filter target to trigram column (e.g. `field: 'name_trigrams'`).
    - Extracts 3-character slices from search query and hashes each trigram.
    - Emits rewritten `IDataFilter`: `{ field: 'name_trigrams', operator: 'contains', value: trigramCandidates }`.
  - **Range Filtering (`<`, `<=`, `>`, `>=`)**:
    - Translates filter target to shadow bucket column (e.g. `field: 'salary_bucket'`).
    - Emits rewritten `IDataFilter`: `{ field: 'salary_bucket', operator: 'in', value: bucketCandidates }`.
  - **Compound Query Combination**:
    - Seamlessly preserves `and`, `or`, `nor`, `nand` compound trees so the consumer's ORM/database layer can execute the query directly.
- [x] **Stateless Edge & Serverless Support**:
  - Zero server session cache dependency: works natively in stateless environments (Cloudflare Workers, serverless functions, Node HTTP).
  - Domain separation between persistence data keys and blind index HMAC keys.
- [x] **Client Provider Contract Synchronization**:
  - `CAPIFlatServerDataProvider` and `CAPITreeServerDataProvider` send standard filter descriptors without needing custom manual query formatting.
  - Returns encrypted envelopes with total count and paginated page slices.
  - Client provider transparently decrypts received page rows on arrival via `decryptPageRows()` before updating datatable display rows.
- [x] **Automated Test Suite**:
  - Create `packages/katlux-providers/services/DataProvider/task-032-server-encrypted-middleware.spec.ts`.
  - Verify exact match rewriting, substring trigram containment rewriting, range bucket rewriting, compound filter conjunctions, and integration with `CAPIFlatServerDataProvider`.
- [x] **Documentation**:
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
