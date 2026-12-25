# [TASK-290] Default to POST/auto query transport when an encrypted filter is present

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/DataProvider/**`)
- **Type**: `Security Hardening`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T11:25:38.916Z
- **Updated**: 2026-12-25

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

Re-milestoned to pre-opensource (Batch B — Fail-Closed Transport, Token & Range Guardrails; normalized from 'post opensource').

---

## 4. Acceptance Criteria

- [ ] Decision recorded: default transport for encrypted filters (POST/auto vs GET) with rationale.
- [ ] Test: an encrypted-field filter is sent in the request body by default, never in the URL.
- [ ] Test: non-encrypted filters keep the documented transport behavior.
- [ ] Migration or opt-out path is documented for existing GET-only servers.
- [ ] Docs, showcase pages, MCP manifests (rebuilt) and skill files are updated for any changed usage.
