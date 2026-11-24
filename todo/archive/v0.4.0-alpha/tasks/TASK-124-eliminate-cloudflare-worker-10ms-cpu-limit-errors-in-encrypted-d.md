# [TASK-124] Eliminate Cloudflare Worker 10ms CPU Limit Errors in Encrypted Datatable Showcase Endpoint

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `apps/showcase` (`apps/showcase/server/api/encryptedDataList.get.ts`, `apps/showcase/server/utils/encryptedDatatableFixture.ts`, `apps/showcase/pages/components/datatable.vue`)
- **Type**: `Optimization`
- **Related Tasks**: TASK-123
- **Assignee**: Unassigned
- **Created At**: 2026-11-22T21:53:50.619Z
- **Updated**: 2026-11-24
- **Closed At**: 2026-11-24T12:33:38.904Z

---

## 1. Objective

Cloudflare Workers / Pages Functions metrics show 53,471 "Exceeded CPU Time Limits" errors (75th percentile CPU time at the 10 ms Free-plan ceiling, 99th percentile at ~210 ms). Because Cloudflare Workers are stateless and this public showcase has no login gate, bots and crawlers continually hit cold Worker isolates where `globalStorage` is empty. On every cold isolate request, `apps/showcase/server/api/encryptedDataList.get.ts` executes `_generateEncryptedRecords(100)` at request time—performing 100,000-iteration KDF derivations, 300 AES-256-GCM field encryptions, and ~3,000 trigram HMAC-SHA256 operations (`CSearchIndex.indexRowDecrypted`) inside a single 10 ms CPU budget. Additionally, `apps/showcase/pages/components/datatable.vue` configures `SSR: true` on `serverSideEncryptedDataProvider` even though the table is wrapped in `<ClientOnly>` and fetches its session key in `onMounted` from `/api/demoCryptoSession`.

---

## 2. Scope & Requirements

- 1. Create a hardcoded/pre-generated static fixture (`apps/showcase/server/utils/encryptedDatatableFixture.ts`) containing the 100 deterministically encrypted enterprise records (`name`, `email`, `salary` AES-256-GCM envelopes), their precomputed blind-index equality tokens and trigram arrays (`name_bidx`, `name_trigrams`, `email_bidx`, `email_trigrams`), and the plaintext lookup map used by `CSearchIndex.setDecryptedRowResolver` for short-query verification.
- 2. Refactor `apps/showcase/server/api/encryptedDataList.get.ts` for stateless Cloudflare execution: remove request-time `_generateEncryptedRecords(100)` and `globalStorage` lazy-generation reliance, and instead ingest the static fixture into `CSearchIndex` via `CSearchIndex.indexRows()` (which natively ingests precomputed `*_bidx` and `*_trigrams` fields with zero WebCrypto calls) so only the incoming search query term is hashed at request time (<2 ms CPU). Strip the internal `*_bidx` / `*_trigrams` fields when returning the paginated `cleanRows` wire response.
- 3. Keep `SSR: true` (with `decryptOnSSR: false`) on `serverSideEncryptedDataProvider` in `apps/showcase/pages/components/datatable.vue` so Page 1's encrypted envelopes are embedded into the prerendered SSR payload at build time (saving a runtime `/api/encryptedDataList` Worker call on initial page load), and provide an async `key: () => ensureServerDemoKey()` resolver so client-side SSR hydration waits for `/api/demoCryptoSession` before decrypting.
- 4. Verify `apps/showcase/server/api/encryptedDataList.spec.ts` passes with identical wire format, client decryption integrity, and search semantics.

---

## 3. Notes

Architectural Decision (Option 1 - Static Precomputed Fixture): Because Cloudflare Workers are stateless and public showcase endpoints receive unauthenticated bot/crawler traffic across cold isolates, in-memory `globalStorage` caching is ineffective. We intentionally trade ~120 KB of static fixture data (cached by Cloudflare edge and browsers) to eliminate all 300 AES-GCM field encryptions and ~3,000 trigram HMAC derivations at request time, utilizing `CSearchIndex.indexRow()`'s built-in ingestion of precomputed `*_bidx` and `*_trigrams` fields.

---

## 4. Acceptance Criteria

- [x] Eliminate request-time 100-row KDF + 300-field AES-GCM encryption + trigram HMAC indexing cold-start bottleneck in `apps/showcase/server/api/encryptedDataList.get.ts` while preserving real AES-GCM envelopes and `CSearchIndex` search verification
- [x] Audit `serverSideEncryptedDataProvider` initialization in `apps/showcase/pages/components/datatable.vue` so prerendering or SSR does not fire redundant keyless `/api/encryptedDataList` requests before `onMounted` fetches `/api/demoCryptoSession`
- [x] Verify `apps/showcase/server/api/encryptedDataList.spec.ts` and the encrypted server-side datatable demo pass with <10 ms Worker CPU execution budget per request
