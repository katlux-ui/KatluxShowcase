# [TASK-137] Fix decrypted row cache 5,000-row limit dropping rows in filter and sort

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: @katlux/providers
- **Type**: `bug`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:42:21.656Z
- **Updated**: 2026-11-26
- **Closed At**: 2026-11-26T17:15:47.872Z

---

## 1. Objective

The decrypted row cache is hard-capped at 5,000 rows; rows beyond this limit are silently dropped during filtering and produce incorrect sorting results.

- A fixed 5,000-entry limit was added to the cache, and the filter evaluator treats any encrypted row missing from the cache as "not matched" while emitting only a single `console.warn`.
- Live test findings:
  - With 6,000 rows, a `contains` filter returned 2,500 out of 3,000 actual matches.
  - Sorting by an encrypted field returned `match-03992` as the first row instead of `match-00002`.
  - In the tree provider, navigating to page 2 and back to page 1 changed the contents of page 1 because each page change re-decrypted evicted rows.

Affected Files:
- `AEncryptedClientProvider.ts:22-28`
- `CFlatClientDataProvider.ts:398-421, 523-529`
- `CTreeClientDataProvider.ts:41`

---

## 2. Scope & Requirements

@katlux/providers encrypted client providers (flat & tree)

---

## 3. Notes

Security Priority #1 constraint: Fix by decrypting cache-miss rows on the fly during filter/sort — do NOT make unbounded plaintext RAM caching the default (decryptedCache remains opt-in/bounded to protect client RAM).

---

## 4. Notes

Wave 4 (Encrypted Client Providers) — Bounded LRU memory optimization (`CLruMap(5000)`) must never act as a lossy synchronous filter truth source. Uncached rows must be decrypted asynchronously in chunks (or require explicit indexed mode) with zero silent row drops.

---

## 5. Acceptance Criteria

- [x] Decrypt rows on the fly when not present in the cache, or make the cache limit configurable when decryptedCache is enabled.
- [x] Ensure filtering and sorting over >5,000 rows in flat and tree encrypted client providers return accurate, complete results.
- [x] Add unit tests with >5,000 rows verifying filter accuracy, sort order, and page navigation stability.
- [x] Architectural invariant (Priority 1 & 2 over Priority 4): Making maxDecryptedCacheSize configurable is NOT an acceptable standalone fix—bounded caches must never silently drop rows or corrupt sort order when dataset size exceeds cache capacity.
