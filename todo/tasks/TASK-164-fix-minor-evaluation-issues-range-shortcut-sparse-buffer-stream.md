# [TASK-164] Fix minor evaluation issues (range shortcut, sparse buffer, stream debounce/flicker, locale, dedup key, SSR guard, _rangeCache)

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:50:57.449Z
- **Updated**: 2026-11-26

---

## 1. Objective

Collection of minor issues identified in the evaluation:
1. Range resolution page-1 shortcut: Returns rows 21–30 when on page 3.
2. Sparse buffer gaps: Gaps in the sparse buffer can throw errors in charts.
3. Filtered streaming `rowCount` flicker: `rowCount` flickers `20 → 1 → 20 → 2` during filtered streaming.
4. 16 ms stream refresh debounce: On fast chunks, the table stays empty until the stream finishes.
5. Sort vs. filter locale precedence: Sort and filter resolve `locale` with different precedence.
6. Deduplication key: Still does not include `skipDecryption`.
7. Pre-encrypted row indexing: Indexing of pre-encrypted rows lacks a `decryptOnSSR` guard on the server.
8. Unbounded `_rangeCache`: `_rangeCache` grows without bound.

---

## 2. Scope & Requirements

- Data providers (range resolution, sparse buffer, streaming, deduplication, `_rangeCache`, SSR indexing)
- `block-charts` (sparse buffer handling)

---

## 3. Notes

Aligned milestone to `v0.5.0-opensource` (matching `TASK-217` Phase 2). Note: Item 7 (`decryptOnSSR` guard when indexing pre-encrypted rows on the server) is a Priority-1 SSR confidentiality requirement and must be verified with dual-case SSR tests.

---

## 4. Acceptance Criteria

- [ ] Fix range resolution page-1 shortcut returning rows 21-30 on page 3, and bound _rangeCache so it does not grow indefinitely.
- [ ] Handle sparse buffer gaps safely so charts do not throw errors.
- [ ] Fix filtered streaming rowCount flicker (20 -> 1 -> 20 -> 2) and 16 ms stream refresh debounce leaving tables empty on fast chunks until stream completion.
- [ ] Unify sort/filter locale resolution precedence, include skipDecryption in deduplication keys, and add decryptOnSSR guard for indexing pre-encrypted rows on the server.
