# [TASK-124] Eliminate Cloudflare Worker 10ms CPU Limit Errors in Encrypted Datatable Showcase Endpoint

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `apps/showcase` (`apps/showcase/server/api/encryptedDataList.get.ts`, `apps/showcase/pages/components/datatable.vue`)
- **Type**: `Optimization`
- **Related Tasks**: TASK-123
- **Assignee**: Unassigned
- **Created At**: 2026-11-22T21:53:50.619Z

---

## 1. Objective

Cloudflare Workers / Pages Functions metrics show 53,471 "Exceeded CPU Time Limits" errors (75th percentile CPU time at the 10 ms Free-plan ceiling, 99th percentile at ~210 ms). On every cold Worker isolate start, `apps/showcase/server/api/encryptedDataList.get.ts` runs `_generateEncryptedRecords(100)` at request time—performing 100,000-iteration KDF derivation, 300 AES-256-GCM field encryptions, and 100 `CSearchIndex.indexRowDecrypted` trigram HMAC indexing operations inside a single request. Additionally, `apps/showcase/pages/components/datatable.vue` configures `SSR: true` on `serverSideEncryptedDataProvider` even though the table is wrapped in `<ClientOnly>` and fetches its session key in `onMounted` from `/api/demoCryptoSession`.

---

## 2. Scope & Requirements

- 1. Optimize `apps/showcase/server/api/encryptedDataList.get.ts` cold-start dataset initialization so it does not execute 300 AES-GCM encryptions and 100 trigram HMAC indexing passes inside a single 10 ms Free-plan Worker request, while keeping real encrypted wire envelopes and blind-index search evaluators intact.
- 2. Update `serverSideEncryptedDataProvider` in `apps/showcase/pages/components/datatable.vue` so it does not trigger redundant keyless SSR requests during prerender/server render before `onMounted` retrieves the demo session key.
- 3. Verify `apps/showcase/server/api/encryptedDataList.spec.ts` passes with identical wire format and search semantics.

---

## 3. Acceptance Criteria

- [ ] Eliminate request-time 100-row KDF + 300-field AES-GCM encryption + trigram HMAC indexing cold-start bottleneck in `apps/showcase/server/api/encryptedDataList.get.ts` while preserving real AES-GCM envelopes and `CSearchIndex` search verification
- [ ] Audit `serverSideEncryptedDataProvider` initialization in `apps/showcase/pages/components/datatable.vue` so prerendering or SSR does not fire redundant keyless `/api/encryptedDataList` requests before `onMounted` fetches `/api/demoCryptoSession`
- [ ] Verify `apps/showcase/server/api/encryptedDataList.spec.ts` and the encrypted server-side datatable demo pass with <10 ms Worker CPU execution budget per request
