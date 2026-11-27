# [TASK-151] Fix showcase encrypted datatable demo and eliminate server-side plaintext filtering

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `apps/showcase` & `server` (`apps/showcase/pages/components/datatable.vue`, `server/**`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:47:58.177Z
- **Updated**: 2026-11-27
- **Closed At**: 2026-11-27T00:24:29.240Z

---

## 1. Objective

The encrypted search demo in the showcase is broken and the server filters on plaintext:
1. `apps/showcase/pages/components/datatable.vue` (lines 78, 267-283) is missing `hmacKey` in its encryption configuration, causing every search to throw `ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK`.
2. `server/utils/encryptedDatatableFixture.ts` (lines 18-43) carries plaintext records and raw index key bytes in the same source file.
3. `server/api/encryptedDataList.get.ts` (lines 116-119, 186) evaluates filters directly on those plaintext records and returns unauthenticated row counts, contradicting the page's "Zero Database Plaintext" heading.

---

## 2. Scope & Requirements

- Fix encryption configuration in `apps/showcase/pages/components/datatable.vue` to include `hmacKey`.
- Refactor `server/utils/encryptedDatatableFixture.ts` and `server/api/encryptedDataList.get.ts` so the server stores only encrypted payloads + blind/bucket indexes and filters without plaintext access.
- Ensure unauthenticated row count leakage is addressed and verify the showcase demo works end-to-end.

---

## 3. Notes

Showcase is an unauthenticated public live demo. Focus on configuring hmacKey in datatable.vue and ensuring encryptedDataList.get.ts filters using blind-index/bucket tokens rather than plaintext; do not over-engineer authentication for the public demo.

---

## 4. Acceptance Criteria

- [x] `apps/showcase/pages/components/datatable.vue` configures `hmacKey` properly so encrypted search does not throw `ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK`.
- [x] `server/utils/encryptedDatatableFixture.ts` and `server/api/encryptedDataList.get.ts` do not store plaintext records alongside raw index key bytes or evaluate filters on plaintext records.
- [x] The server endpoint filters using blind-index/bucket tokens (matching the "Zero Database Plaintext" claim) and does not leak unauthenticated row counts.
- [x] Showcase encrypted datatable demo works end-to-end and passes checks/tests.
