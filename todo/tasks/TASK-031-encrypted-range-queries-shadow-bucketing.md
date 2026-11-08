# [TASK-031] Encrypted Range Queries & Filtering via Plaintext Shadow Bucketing

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` / `CSearchIndex`, `ADataProvider`, `CFlatClientDataProvider`
- **Related RFC**: `[RFC-001]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/RFC-001-encrypted-search-and-filtering.md)
- **Related Task**: `[TASK-032]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-032-server-provider-encrypted-query-middleware.md)
- **Assignee**: Closed by AI Agent

---

## Description

Implement encrypted range query filtering (`<`, `<=`, `>`, `>=`) across sensitive encrypted numeric and date fields using coarse plaintext shadow bucketing.

Because AES-256-GCM ciphertexts cannot be compared or ordered without leaky order-preserving encryption (OPE), shadow bucketing generates coarse discrete bucket values (e.g., date -> year/quarter/month, or numeric values -> stepped tiers/ranges) stored alongside encrypted envelopes.

When evaluating datatable queries, coarse candidate filtering is performed on bucket indices, followed by lazy client-side row decryption of candidate page rows to verify fine-grained range criteria (e.g. `row.salary > 82000`).

---

## Relationship to RFC-001 & TASK-032

- **`RFC-001` (Master Architectural RFC)** coordinates all searchable encryption strategies in Katlux (deterministic blind indexing, trigrams, and shadow bucketing).
- **`TASK-031` (Client-Side Focus - This Task)** provides the core mathematical bucketing functions (`computeDateBucket`, `computeSteppedBucket`, `computeTierBucket`, `resolveBucketsForRange`) in `rangeBucketing.ts` and `CSearchIndex`, powering in-memory two-stage range filtering and lazy verification in `CFlatClientDataProvider` and `CTreeClientDataProvider`.
- **`TASK-032` (Server-Side Focus)** leverages `resolveBucketsForRange` from TASK-031 inside `rewriteEncryptedFilters` to rewrite high-level client range filters into database query clauses targeting indexed shadow columns (`salary_bucket IN (...)`) without decrypting rows on the persistence server.

---

## Acceptance Criteria

- [x] **Configurable Bucket Resolvers in `CSearchIndex`**:
  - **Date / Timestamp Bucketing**:
    - Support granularity options: `'year'`, `'quarter'`, `'month'`, `'week'`, `'day'`.
    - Map ISO date strings and Unix timestamps to deterministic bucket keys (e.g. `2026-Q1`, `2026-03`).
  - **Numeric Stepped Bucketing**:
    - Support fixed-step intervals (e.g., step size 10,000 -> `0-9999`, `10000-19999`).
    - Support logarithmic/tier thresholds (e.g., `[0, 25000, 50000, 100000, 250000, 500000]`).
- [x] **Range Query Candidate Resolution**:
  - Implement `resolveBucketsForRange(operator, targetValue, bucketConfig)` in `CSearchIndex`:
    - Given an operator (`>`, `>=`, `<`, `<=`, `between`) and target value, compute the set of eligible bucket keys.
    - Intersect candidate record IDs from matched bucket sets.
- [x] **Two-Stage Provider Filtering Integration**:
  - Ingest shadow bucket indices during `setData()` in `CFlatClientDataProvider` and `CTreeClientDataProvider` when configured under provider encryption options:
    ```ts
    encryption: {
      enabled: true,
      fields: ['salary', 'birthDate'],
      rangeBuckets: {
        salary: { type: 'stepped', step: 25000 },
        birthDate: { type: 'date', granularity: 'year' }
      }
    }
    ```
  - **Stage 1 (Coarse Filtering)**: Quickly eliminate records outside candidate buckets using in-memory bucket sets.
  - **Stage 2 (Fine-Grained Verification)**: Lazily decrypt the remaining candidate rows on the projected page slice to evaluate exact comparison (`row.salary >= 82500`).
- [x] **Zero-Leakage Security Guarantees**:
  - Ensure bucket tokens reveal only coarse group membership, never exact values.
  - Domain separation between bucketing configurations and AES-256-GCM keys.
- [x] **Automated Test Suite**:
  - Create `packages/katlux-providers/services/EncryptionProvider/task-031-range-shadow-bucketing.spec.ts`.
  - Validate numeric range boundaries, date intervals, empty results, compound filters, and integration with `CFlatClientDataProvider`.
- [x] **Documentation**:
  - Update `RFC-001-encrypted-search-and-filtering.md` marking range queries complete.
  - Update Katlux encryption skill files and MCP encryption manifest with range bucketing recipes.

---

## Technical Notes

- Keep bucket indices parallel to `allData` without mutating the original encrypted row envelopes.
- Decryption must remain lazy: only decrypt rows belonging to the active datatable page slice after bucket filtering.

---

## Verification

- Command: `npx vitest run packages/katlux-providers/services/EncryptionProvider/task-031-range-shadow-bucketing.spec.ts`
