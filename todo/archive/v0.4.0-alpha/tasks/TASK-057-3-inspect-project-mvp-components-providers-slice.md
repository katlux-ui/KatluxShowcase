# [TASK-057-03] Phase 1 MVP: `katlux_inspect_project` — Overview, Components, Providers, API Linking & Slice

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High / Core Value Delivery)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp` (`src/index.ts`, new `src/tools/inspectProject.ts`, `src/introspection/analyzers/*`, `src/types/tools.ts`)
- **Parent Task**: `TASK-057`
- **Related Tasks**: `TASK-057-1` (scanner & security), `TASK-057-2` (fixture & baseline)
- **Assignee**: Unassigned

---

## 1. Objective

_No objective provided._

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. Goal

Deliver the smallest version of the tool that covers the most common Katlux task: **UI component ↔ data provider ↔ API route**. SQL, ORMs, presets and types come in later phases.

---

## 4. Tool Schema

```typescript
export interface IInspectProjectArgs {
  /** Phase 1 scopes ('overview' | 'stats' | 'components' | 'providers' | 'slice'). Later phases add 'sql' (057-5), 'presets' and 'types' (057-6). */
  scope?: 'overview' | 'stats' | 'components' | 'providers' | 'slice' // default 'overview'
  /** Keyword, entity, page, component (e.g. 'KDatatable'), CSS class/token, DB table, or relative path. Required for 'slice'. */
  target?: string
  /** If true (with target), includes the exact Lstart-Lend source code snippet (via safeReadFile + redaction) to save a read_file turn. Default: false. */
  includeCode?: boolean
  /** If true (with target), runs a fast on-demand `git log -n 3 --oneline` for matched files and lists linked todo/ tasks (TASK-xxx/BUG-xxx). Default: false. */
  includeGit?: boolean
  /** Max items before truncation (bounded by the ~800-token response cap). */
  limit?: number
  /** 'text' (default, compact) | 'json' (programmatic) */
  format?: 'text' | 'json'
  /** Project root; validated by assertInspectableRoot (TASK-057-1). */
  cwd?: string
}
```

- Registered as a **separate tool** in `src/index.ts` and supported in `katlux_batch`. No `project:` prefix in `katlux_query`.
- Uses the shared RAM-only `IWorkspaceIndex` from `TASK-057-1` (pre-warmed on `startServer()` and delta-synced on each tool invocation; rebuilds the cross-stack connection graph only when files are added, modified, or deleted).
- **AI Agent Routing Guidance**: Update the MCP tool description and `.agents/skills/KATLUX_INDEX.md` to instruct AI agents to call `katlux_inspect_project` (`scope: 'slice'` or `'overview'`) **before** running `grep` or reading multiple project files.

---

## 5. Analyzers (Built-In Zero-Dependency Scanners — Never Read `node_modules`)

### 3.1 Pages, Components & Stylings (`scope: 'components'`) — Bidirectional
- Parse `.vue` SFC `<template>` blocks (both **Pug** indentation trees and **HTML** tag trees) and `<style>` blocks using a fast built-in scanner inside `@katlux/mcp` (no `createRequire` from `node_modules`), mapping all line numbers back to the original `.vue` file.
- **Bidirectional Page ↔ Custom Component ↔ Katlux `K*` Component tree**:
  - Track both **Katlux components** (from `components.manifest.json`, normalizing `KDatatable`, `k-datatable`, `LazyKDatatable`, `KBlock*`) **and** the **project's own custom Vue components** (`components/**/*.vue`).
  - Record edges in **both directions (`uses` ↔ `usedBy`)**: querying a Page shows all child custom components and Katlux components inside it; querying a custom component or `KDatatable` shows every Page and parent component that renders it.
- **Bidirectional Page / Component ↔ Styling relations**:
  - Extract `<style>` block line ranges (`scoped` / `lang`), imported `.scss`/`.css` files, CSS class names used in `<template>` vs defined in `<style>`, and any `--k-*` design tokens used or overridden in the component/page.
  - Index in both directions so querying a Page/Component shows its styles/classes/tokens, and querying a CSS class (`.order-card`) or token (`--k-button-bg`) shows every Page, Component, and `.scss`/`.css` file that defines or uses it.
- Extract per component usage: bound props / `v-model`(s), static attributes, slots (`#cell-*`, `#row`, …), listeners (`@update:*`, …), parent/child nesting for overlays (`KModal` children).
- Extra check: props on Katlux components not present in `components.manifest.json` are flagged (`unknownProp: pagesize → did you mean pageSize?`), and any **`@deprecated` Katlux props, events, or components** are flagged with their replacement notice (`deprecated: <reason>`).

### 3.2 Providers & Katlux Composables (`scope: 'providers'`) — Bidirectional
- Parse `.ts`/`.js` and `.vue` `<script>` / `<script setup>` blocks with a fast built-in TypeScript/JS declaration & call scanner.
- Extract JSDoc **`/** @deprecated ... */`** annotations on project classes, composables, functions, and imported `node_modules` `.d.ts` symbols so any caller in the dependency graph is warned (`[deprecated] uses X — @deprecated: Use Y instead`).
- Detect `new <Class>(…)` where `<Class>` is in `providers.manifest.json`, as well as Katlux composable calls (`useKatluxPreset`, provider composables). Summarize option keys; values pass through `redactProviderOptions` (TASK-057-1). **Encryption keys/passphrases are always `<redacted>`.**
- `setAPIUrl(arg)`: string literal → `resolved`. Template literal / variable → `dynamic`, with candidate routes when the static prefix matches.
- **Bidirectional Provider ↔ Component ↔ Page binding**:
  - same SFC, `:dataProvider="x"` → `resolved`.
  - explicit import (relative, `~`, `@`, `#imports` aliases; follow 1 hop) → `resolved`.
  - Nuxt auto-imported composable matched by name (`useOrders()` → `composables/useOrders.ts`) → `inferred`.
  - provider passed via props from a parent Page into a child Component → linked across `Page <-> ChildComponent <-> Provider`.

### 3.3 API route linking (Single-App & Monorepo / `KatluxShowcase` Support) — Bidirectional
- Map Nuxt file-based server routes across standard Nuxt 3 (`server/api/**`), Nuxt 4 (`app/` + `server/api/**`), and monorepo workspaces (`apps/*/server/api/**`, such as `apps/showcase/server/api/**` in `KatluxShowcase`):
  - `server/api/**` → `/api/**`, `server/routes/**` → `/**`.
  - Handle method suffixes (`.get`, `.post`, …), `index`, `[param]`, and `[...slug]`.
- Match provider URLs in both directions: querying a Page/Provider shows its API route; querying an API route (`/api/FlatData` or `FlatData.ts`) shows every Provider, Component, and Page that calls it.

### 3.4 Overview (`scope: 'overview'`, default) & Diagnostics Report (`scope: 'stats'` + CLI `--stats`)
- **`scope: 'overview'` (default, ~200 tokens target)**:
  - Framework (Nuxt/Vue versions), installed `@katlux/*` packages and versions.
  - Counts: pages, custom components, Katlux component usages (top 10 by frequency), providers, server routes.
  - 1-line index summary (`Index: <N> files, <MB> RAM, cold <X>ms / warm <Y>ms`).
  - One-line hint: *"Use scope:'slice' target:'<entity>' for a cross-stack view, or scope:'stats' for memory & index diagnostics."*
- **`scope: 'stats'` & Terminal CLI (`npx @katlux/mcp --stats` / `npm run ai:mcp:stats`)**:
  - Full diagnostic report of the workspace index:
    1. **Performance & Timing**: Cold scan duration (`coldMs`), last delta sync duration (`warmMs`), cache hit rate (`cached` / `reparsed` / `deleted`), pre-warm status, and total sync count.
    2. **Memory (RAM) Usage**: Workspace index footprint in RAM (Layer 1 `files` KB/MB + Layer 2 `graph` KB/MB + lazy `.d.ts` cache KB), active workspaces count in `Map<string, IWorkspaceIndex>`, and Node.js process memory (`heapUsed`, `heapTotal`, `rss`).
    3. **Files Analyzed Breakdown**: Total indexed vs. skipped (`.gitignore`, secret denylist, binary/oversized), broken down by category (`.vue` pages/components, `.ts`/`.js` routes/composables/modules, `.scss`/`.css` styles, `.sql`/ORM schemas, `todo/*.md` tasks).
    4. **Bidirectional Graph & Entity Counts**: Total Katlux usages, custom components, DataProviders, API routes, DB objects (SQL/ORM/NoSQL), classes/types, cross-stack edges (`resolved`, `inferred`, `dynamic`), and any flagged warnings (`unknownProp`, unknown `--k-*` tokens).

### 3.5 Bidirectional Slice (`scope: 'slice'`, requires `target`) & On-Demand Context (`includeCode`, `includeGit`, `todo/`)
- Case-insensitive match of `target` against Pages, Custom Components, Katlux Components, CSS classes/`--k-*` tokens, Provider names/URLs, API routes, Classes/Types, or DB tables/collections.
- **Transitive Bidirectional Traversal (Top-Down & Bottom-Up)**:
  - If `target` is a **Page** (`orders.vue`), traverses **downward**: `Page → Custom Components & Katlux Components (+ Stylings/Classes/Tokens) → Providers → API Routes → Classes/Services → DB Tables/Collections & Types`.
  - If `target` is a **Database Table/Collection**, **Class/Type**, **CSS Class/Token**, or **Component**, traverses **upward & downward**: showing the exact **Pages** and **Components** affected at the top of the stack!
- **Related `todo/` Tasks**: Automatically lists any `TASK-xxx`, `BUG-xxx`, or `DEBT-xxx` files in `todo/` that reference the matched files/components.
- **`includeCode: true` (opt-in)**: Appends the exact `file:Lstart-Lend` source code snippet (via `safeReadFile` + `redactProviderOptions`) for matched items.
- **`includeGit: true` (opt-in)**: Appends the last 3 git commits (`git log -n 3 --oneline -- <file>`) for matched files.
- Ranking: exact identifier match > path segment match > substring. Deterministic ordering.

---

## 6. Output Contract

Follows the epic's shared contract (§4 of TASK-057): compact text by default, `resolved` / `inferred` / `dynamic` labels, ≤ ~800-token cap, truncation line with a suggested narrowing query, stable sort (path, then line).

---

## 7. Acceptance Criteria

- [x] `katlux_inspect_project` registered, schema-validated with `zod`, usable inside `katlux_batch`.
- [x] Fixture tests cover: Pug + HTML templates, kebab-case and `LazyK*` names, unknown `K*` tags, unknown-prop flagging, static and dynamic `setAPIUrl`, method-suffix / param / catch-all routes, alias imports, auto-imported composables, provider passed via props.
- [x] **Precision of `resolved` links = 100%** on the fixture; recall ≥ 90% of ground-truth locations for scenarios S1, S3 and S4.
- [x] Encryption keys never appear in output (test asserts the fake key string is absent).
- [x] Every response stays within the size cap; truncation hint present when truncated.
- [x] Output is byte-identical across two consecutive runs on an unchanged fixture.
- [x] Works seamlessly on `KatluxShowcase` itself (verified by inspecting `datatable` / `treeview` pages in `apps/showcase/`).
- [x] Token-efficiency suite integration ready, tested via `inspectProject.spec.ts`.
- [x] `npm run ai:check` 0 errors; `npm run ai:test` passes.
