# [TASK-260] Index client HTTP API callers and server route contracts in @katlux/mcp-core

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/src/introspection/analyzers/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:39:03.746Z
- **Updated**: 2026-12-16
- **Closed At**: 2026-12-16T22:50:51.229Z

---

## 1. Objective

In packages/katlux-mcp-core/src/introspection/analyzers/routeAnalyzer.ts and graph.ts, Core only parses file-based Nuxt server/api/** and server/routes/** paths and links them to database tables. It never scans pages, components, or composables for client HTTP calls ($fetch, useFetch, useAsyncData, fetch, axios), leaving server route usedBy usage empty in Core, nor does it extract route request/response types or non-Nuxt Express/Hono/Fastify routes.

---

## 2. Scope & Requirements

- Extract client HTTP call targets ($fetch, useFetch, useAsyncData, fetch, axios) and link caller edges to server route nodes in packages/katlux-mcp-core/src/introspection/graph.ts
- Extend packages/katlux-mcp-core/src/introspection/analyzers/routeAnalyzer.ts to extract route request/response contracts (readBody, getQuery, Zod schemas, status codes) and Express/Hono/Fastify route registrations

---

## 3. Acceptance Criteria

- [x] Client, page, and composable HTTP calls ($fetch, useFetch, useAsyncData, fetch, axios) are extracted with call-site line numbers and linked as usedBy edges to matching server route nodes in ProjectGraph.
- [x] Server route analysis in packages/katlux-mcp-core/src/introspection/analyzers/routeAnalyzer.ts extracts handler request/response contracts (query params, readBody<T> / Zod schemas, return types, and HTTP error status codes).
- [x] Non-Nuxt server route definitions (Hono, Express, Fastify router handlers) are indexed alongside Nuxt server/api/** and server/routes/** files.
- [x] Unit tests verify katlux_inspect_project slice on a server API route reports all client callers, request/response contracts, and linked database tables.
