# [TASK-238] Add opt-in POST JSON-body query transport for encrypted server filters

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/DataProvider/CAPIFlatServerDataProvider.ts`, `CAPITreeServerDataProvider.ts`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:26:58.297Z
- **Updated**: 2026-12-13

---

## 1. Objective

CAPIFlatServerDataProvider and CAPITreeServerDataProvider always transmit rewritten encrypted filters (HMAC blind-index token arrays, trigram arrays, and range-bucket lists) in the HTTP GET URL query string. Large encrypted queries (for example, an `in` query over 120 emails produces an ~8.9 KB URL) risk HTTP 414 URI Too Long failures across proxies/CDNs and expose search tokens and bucket labels in HTTP access logs, proxy logs, browser history, and Referer headers. While GET should remain the default for standard REST endpoints, there is currently no opt-in POST JSON-body query transport for sensitive or large encrypted filter payloads.

---

## 2. Scope & Requirements

- packages/katlux-providers/services/DataProvider/CAPIFlatServerDataProvider.ts, CAPITreeServerDataProvider.ts, and services/types/** — add an opt-in query transport configuration (e.g. queryMethod: 'GET' | 'POST' or filterTransport: 'query' | 'body' | 'auto' with configurable URL-length threshold) while keeping GET as default
- packages/katlux-providers/services/RequestProvider/** — ensure cache keys, request deduplication, and bindRequestContextAad handle POST query-body requests cleanly
- packages/katlux-providers/tests/DataProvider/** — add unit tests covering default GET, opt-in POST body transport (flat + tree), large encrypted token sets (120+ tokens), and cache/dedup keys
- Update affected showcase docs, MCP manifests (npm --workspace=@katlux/mcp-helper run build:manifests), and .agents/skills/katlux-providers/providers/{api-protocol,CAPIFlatServerDataProvider,CAPITreeServerDataProvider,encryption-searchable}.md

---

## 3. Notes

This task is a subtask of TASK-250.

A mandatory GET-to-POST switch was previously rejected in TASK-213 to preserve REST ergonomics. This task adds an opt-in POST JSON-body transport (and/or optional URL-length threshold) without breaking default GET endpoints.

---

## 4. Acceptance Criteria

- [x] CAPIFlatServerDataProvider and CAPITreeServerDataProvider support an explicit opt-in POST JSON-body query transport option (keeping GET as the default for backward compatibility) so blind-index tokens and range-bucket labels are not forced into URL query strings
- [x] Large encrypted filter payloads (e.g. 120+ email tokens producing >8 KB as a query string) transmit reliably via the POST body transport without exceeding URL length limits or embedding tokens in the request URL
- [x] Cache keys, request deduplication, and bindRequestContextAad behave deterministically when the POST query transport is active
- [x] Unit tests cover flat and tree API server providers in both default GET and opt-in POST query modes
- [x] Showcase docs, MCP manifests (npm --workspace=@katlux/mcp-helper run build:manifests), and skill files are updated; npm run ai:test and npm run ai:check pass
