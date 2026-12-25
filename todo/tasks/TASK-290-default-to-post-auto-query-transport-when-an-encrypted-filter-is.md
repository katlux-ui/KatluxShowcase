# [TASK-290] Default to POST/auto query transport when an encrypted filter is present

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/DataProvider/**`)
- **Type**: `Security Hardening`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T11:25:38.916Z
- **Updated**: 2026-12-25
- **Closed At**: 2026-12-25T14:55:33.500Z

---

## 1. Objective

Server data providers keep GET query-string transport by default. When a filter on an encrypted field is rewritten into blind-index tokens, trigram tokens or bucket labels, those values are placed in the URL (about 8.9 KB for 120 emails). URLs end up in access logs, proxies, browser history and hit URL-length limits. POST JSON transport (`queryMethod: 'POST'` / `filterTransport: 'auto'`) exists but is opt-in, so a default setup still leaks tokens into URLs. Industry practice is to keep search tokens out of URLs.

---

## 2. Scope & Requirements

- Evaluate making `filterTransport: 'auto'` (or POST) the default for CAPIFlatServerDataProvider and CAPITreeServerDataProvider whenever the outbound filter references encrypted fields.
- Decide the backward-compatibility policy (breaking default vs. opt-out flag) and the server-side contract for the POST endpoint; keep plain GET for non-encrypted filters unless configured otherwise.
- Review `DEFAULT_QUERY_LENGTH_THRESHOLD` (2048) and whether sort lists and bucket labels must also move to the body.
- Do not weaken existing tests.
- IMPORTANT: if usage, defaults or signatures change in any way, the showcase documentation pages (`apps/showcase/pages/**`), MCP manifests (`packages/katlux-mcp-helper/scripts/manifests/**`, then rebuild with `npm --workspace=@katlux/mcp-helper run build:manifests`) and skill files (`.agents/skills/**`) MUST be updated accordingly.

---

## 3. Notes

### Decision Record
- **Default transport for encrypted queries**: `CAPIFlatServerDataProvider` and `CAPITreeServerDataProvider` now default to `POST` JSON-body transport (`isQuery: true`, target `queryUrl || apiUrl`) whenever `encryption.enabled` is true and the outbound active `filter` OR `sortList` references any encrypted/search-indexed field (`fields`, `blindIndexFields`, `trigramFields`, `rangeBuckets`, `shadowBuckets`). The entire query payload (`pageNumber`, `pageSize`, `filter`, `sortList`, and tree params) moves to the JSON request body so blind-index tokens, trigram tokens, range-bucket labels, and bucket sort metadata never appear in URLs, access logs, proxy logs, browser history, or `Referer` headers — even for short single-token queries below 2048 chars.
- **Plain / non-encrypted queries**: Keep plain `GET` URL query-string transport by default for unfiltered pagination, inactive filters (`active: false`), and non-encrypted filters/sorts unless `queryMethod: 'POST'`, `filterTransport: 'body'`, or `filterTransport: 'auto'` (above `queryLengthThreshold`) is configured.
- **`filterTransport: 'auto'` & `DEFAULT_QUERY_LENGTH_THRESHOLD` (2048)**: Retained `2048` as the conservative cross-proxy URL length cap; under `'auto'`, encrypted queries still always use `POST` body, and non-encrypted queries switch to `POST` body (moving `filter`, `sortList`, and all query params into the body) when the estimated GET URL exceeds `queryLengthThreshold`.
- **Backward compatibility & opt-out**: Existing GET-only servers can explicitly opt out via `filterTransport: 'query'` or `queryMethod: 'GET'`. Dedicated `queryUrl` avoids `POST` collisions with `create()` on `apiUrl`. Showcase `/api/encryptedDataList` also supports `POST` JSON-body queries via `apps/showcase/server/api/encryptedDataList.post.ts`.

### Verification
- `npm --workspace=@katlux/mcp-helper run build:manifests` — regenerated all manifests cleanly.
- `npm run ai:test` — 527 passed (527) | 3901 passed (3901).
- `npm run ai:check` — passed across all 13 monorepo targets (0 errors).

---

## 4. Acceptance Criteria

- [x] Decision recorded: default transport for encrypted filters (POST/auto vs GET) with rationale.
- [x] Test: an encrypted-field filter is sent in the request body by default, never in the URL.
- [x] Test: non-encrypted filters keep the documented transport behavior.
- [x] Migration or opt-out path is documented for existing GET-only servers.
- [x] Docs, showcase pages, MCP manifests (rebuilt) and skill files are updated for any changed usage.
