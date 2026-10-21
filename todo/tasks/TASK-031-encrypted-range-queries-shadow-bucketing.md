# [TASK-031] Encrypted Range Queries & Filtering via Plaintext Shadow Bucketing

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` / `CSearchIndex`, `ADataProvider`, `CFlatClientDataProvider`
- **Related RFC**: `[RFC-001]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/RFC-001-encrypted-search-and-filtering.md)
- **Assignee**: Unassigned

---

## Description

Implement encrypted range query filtering (`<`, `<=`, `>`, `>=`) across sensitive encrypted numeric and date fields using coarse plaintext shadow bucketing.

Because AES-256-GCM ciphertexts cannot be compared or ordered without leaky order-preserving encryption (OPE), shadow bucketing generates coarse discrete bucket values (e.g., date -> year/quarter/month, or numeric values -> stepped tiers/ranges) stored alongside encrypted envelopes.

When evaluating datatable queries, coarse candidate filtering is performed on bucket indices, followed by lazy client-side row decryption of candidate page rows to verify fine-grained range criteria (e.g. `row.salary > 82000`).

---

## Acceptance Criteria

- [ ] **Configurable Bucket Resolvers in `CSearchIndex`**:
  - **Date / Timestamp Bucketing**:
    - Support granularity options: `'year'`, `'quarter'`, `'month'`, `'week'`, `'day'`.
    - Map ISO date strings and Unix timestamps to deterministic bucket keys (e.g. `2026-Q1`, `2026-03`).
  - **Numeric Stepped Bucketing**:
    - Support fixed-step intervals (e.g., step size 10,000 -> `0-9999`, `10000-19999`).
    - Support logarithmic/tier thresholds (e.g., `[0, 25000, 50000, 100000, 250000, 500000]`).
- [ ] **Range Query Candidate Resolution**:
  - Implement `resolveBucketsForRange(operator, targetValue, bucketConfig)` in `CSearchIndex`:
    - Given an operator (`>`, `>=`, `<`, `<=`, `between`) and target value, compute the set of eligible bucket keys.
    - Intersect candidate record IDs from matched bucket sets.
- [ ] **Two-Stage Provider Filtering Integration**:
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
- [ ] **Zero-Leakage Security Guarantees**:
  - Ensure bucket tokens reveal only coarse group membership, never exact values.
  - Domain separation between bucketing configurations and AES-256-GCM keys.
- [ ] **Automated Test Suite**:
  - Create `packages/katlux-providers/services/EncryptionProvider/task-031-range-shadow-bucketing.spec.ts`.
  - Validate numeric range boundaries, date intervals, empty results, compound filters, and integration with `CFlatClientDataProvider`.
- [ ] **Documentation**:
  - Update `RFC-001-encrypted-search-and-filtering.md` marking range queries complete.
  - Update Katlux encryption skill files and MCP encryption manifest with range bucketing recipes.

---

## Technical Notes

- Keep bucket indices parallel to `allData` without mutating the original encrypted row envelopes.
- Decryption must remain lazy: only decrypt rows belonging to the active datatable page slice after bucket filtering.

---

## Verification

- Command: `npx vitest run packages/katlux-providers/services/EncryptionProvider/task-031-range-shadow-bucketing.spec.ts`
