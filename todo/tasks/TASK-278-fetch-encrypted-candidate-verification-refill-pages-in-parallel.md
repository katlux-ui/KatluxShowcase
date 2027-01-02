# [TASK-278] Fetch encrypted candidate-verification refill pages in parallel in server data providers

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/DataProvider/**`)
- **Type**: `Feature`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T22:21:24.452Z
- **Updated**: 2027-01-01
- **Closed At**: 2027-01-01T13:23:13.065Z

---

## 1. Objective

When a server data provider verifies encrypted candidate rows (trigram `contains`/`like`, range buckets, and negated filters that are rewritten to match-all), it fills a page by fetching server pages sequentially, up to `maxCandidateRefillPages` (default 3, hard cap 20). Each refill costs one full network round trip, so a short page caused by discarded candidates takes up to N sequential round trips. This is the dominant latency cost of negated and low-selectivity encrypted searches (decryption itself is cheap by comparison). Refill pages are offset-based and independent of each other, so they can be requested concurrently.

Security constraint: the change must not alter what is sent to the server. The same rewritten filters, tokens, page sizes semantics and sort order must be used; only the timing of requests changes. No plaintext, no new tokens, and no new information may be exposed to the server or database.

---

## 2. Scope & Requirements

- Add bounded parallel prefetch of refill pages in the verified-stream fill logic of `CFlatServerDataProvider` and `CTreeServerDataProvider` (`_ensureVerifiedRowsCount` / `_ensureVerifiedTreeCount`, range fill, and `fetchAll` where applicable), keeping `maxCandidateRefillPages` as the upper bound on total pages and adding a bounded concurrency setting with a safe default.
- Preserve ordering, de-duplication, discarded-row accounting and approximate row-count metadata exactly as in the sequential path; results must be identical to sequential fetching for the same data.
- Honor `AbortSignal`, request-id staleness checks, refresh/invalidate semantics and error handling (a failed or aborted in-flight page must not corrupt or partially apply the verified stream); stop issuing further pages once the target count is reached or the stream is exhausted, without leaking unbounded in-flight requests.
- Do not change the filters, tokens or page parameters sent to the server; verify with tests that the request payloads are identical to the sequential implementation.
- Add tests: equivalence with sequential fetching (randomized data, negated/trigram/range filters), concurrency bound respected, abort/refresh mid-flight, error in one page, cap behavior, SSR normalized-result path, and tree provider parity.
- Add a benchmark or timing test that demonstrates fewer sequential round trips for a multi-page refill.
- Document the behavior everywhere (describe the feature directly, with no internal task or bug IDs in public files): showcase documentation pages under `apps/showcase/pages/**` (server data provider and encryption pages), MCP helper manifests under `packages/katlux-mcp-helper/scripts/manifests/**` followed by `npm --workspace=@katlux/mcp-helper run build:manifests`, and skill files under `.agents/skills/**` (providers and encryption skills), including the new concurrency option and its default.

---

## 3. Notes

Closed after user verified full tests passed with no errors.
- `npm run build -w @katlux/providers`: PASSED.
- `npm --workspace=@katlux/mcp-helper run build:manifests`: PASSED.
- `npm run ai:check`: PASSED across all 13 monorepo targets (0 errors).
- Targeted refill specs (`CFlatServerDataProvider.candidate-pagination.spec.ts`, `CFlatServerDataProvider.parallel-refill.spec.ts`, `CTreeServerDataProvider.parallel-refill.spec.ts`): PASSED (3/3 files, 28/28 tests).
- Full test suite: user confirmed passing with no errors.

---

## 4. Acceptance Criteria

- [x] Parallel refill is implemented in the flat and tree server data providers with a bounded, configurable concurrency and a safe default
- [x] Results, ordering, discarded counts and row-count metadata are identical to the sequential implementation (verified by randomized equivalence tests)
- [x] Request payloads sent to the server are byte-for-byte equivalent to the sequential path; no new information is exposed to the server
- [x] Abort, refresh, error and stale-request paths are covered by tests and leave the verified stream consistent
- [x] Showcase pages, MCP helper manifests (rebuilt) and skill files document the behavior and the new option, with no internal task IDs in public files
- [x] `npm run ai:test` and `npm run ai:check` pass
