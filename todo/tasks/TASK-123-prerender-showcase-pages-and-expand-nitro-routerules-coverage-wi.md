# [TASK-123] Prerender Showcase Pages and Expand Nitro routeRules Coverage Without Breaking Encryption & Provider Demos

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `apps/showcase` (`apps/showcase/nuxt.config.ts`, `apps/showcase/pages/**`)
- **Type**: `Optimization`
- **Assignee**: Unassigned
- **Created At**: 2026-11-22T21:53:24.160Z
- **Updated**: 2026-11-24
- **Closed At**: 2026-11-24T12:06:56.756Z

---

## 1. Objective

In `apps/showcase/nuxt.config.ts`, `routeRules` currently only defines `swr: 3600` for `/`, `/components/**`, and a non-existent `/docs/**` path, leaving `/home/**`, `/directives/**`, `/blocks/**`, `/providers/**`, `/presetting/**`, `/developers/**`, and `/mcp/**` uncached (triggering full Nuxt SSR in Cloudflare Pages Functions on every request). Furthermore, `swr: 3600` still runs Vue SSR inside the Cloudflare Worker on cold hits and hourly revalidations, which frequently exceeds the Cloudflare Free plan 10 ms CPU time limit. Static and client-interactive showcase pages must be migrated to build-time `prerender: true` and comprehensive `routeRules` without breaking interactive encryption or data/cache/request provider example pages.

---

## 2. Scope & Requirements

- 1. Audit all 146 showcase pages in `apps/showcase/pages/**` and classify routes that can be safely prerendered at build time (`prerender: true`) versus routes or API endpoints that require runtime Nitro server execution.
- 2. Update `routeRules` and `nitro.prerender` / `nitro.cloudflare.pages.routes` in `apps/showcase/nuxt.config.ts` to prerender static showcase sections (`/`, `/home/**`, `/components/**`, `/directives/**`, `/blocks/**`, `/providers/**`, `/presetting/**`, `/developers/**`, `/mcp/**`) and replace the unused `/docs/**` rule.
- 3. Ensure interactive encryption and provider showcase pages (client-side WebCrypto demos, `/api/demoCryptoSession` handshake, `/api/encryptedDataList`, `/api/exampleDataList`, `/api/treeDataList`, and `/api/cache-demo`) work seamlessly when their page shell is prerendered and client-side providers initialize on mount.
- 4. Build the showcase (`npm run build:showcase`) and verify the generated Cloudflare `_routes.json` and prerendered `.html` / `_payload.json` outputs.

---

## 3. Acceptance Criteria

- [x] Audit all showcase page routes across `/`, `/home/**`, `/components/**`, `/directives/**`, `/blocks/**`, `/providers/**`, `/presetting/**`, `/developers/**`, and `/mcp/**` and remove obsolete `/docs/**` rule in `apps/showcase/nuxt.config.ts`
- [x] Configure `prerender: true` (and Nitro prerender link crawling / static asset exclusions) for static documentation and client-interactive showcase pages so they are served from Cloudflare Pages CDN with zero Worker invocations
- [x] Verify that client-side encryption demos (`/providers/request/encryption`, `/providers/encryption/**`, encrypted `KDatatable` / `KTree` / `KTreeView` / `KGantt` / `KDataIterator` / `KPagination` tabs) hydrate deterministically without SSR/prerender hydration mismatches or broken WebCrypto flows
- [x] Verify that server-backed provider demos (`/providers/cache/server-side/**`, `/providers/data/flat-api-server-side`, `/providers/data/tree-api-server-side`, `/providers/request/**`) continue to execute live `/api/cache-demo`, `/api/exampleDataList`, and `/api/treeDataList` requests without breaking interactive cache hit/miss/bust or pagination behavior
- [x] Inspect generated `.output/public/_routes.json` after `npm run build:showcase` to confirm prerendered HTML/payload routes and static assets bypass Cloudflare Pages Functions
