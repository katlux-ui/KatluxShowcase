# [TASK-057] Epic: Katlux MCP Workspace Intelligence & Project Introspection (`katlux_inspect_project`)

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High / AI Token Efficiency, Context Compression & Hallucination Prevention)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp` (`packages/katlux-mcp/src/`)
- **Related Tasks**: `TASK-045`, `TASK-047`, `TASK-052`, `TASK-056`, `DEBT-021`, `TASK-011`
- **Assignee**: Unassigned

---

## 1. Objective

_No objective provided._

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. Why We Do This: Using AI Tools More Efficiently

Today `@katlux/mcp` is a **static framework knowledge server**. It knows Katlux's own APIs (components, props, providers, tokens, encryption) and scaffolds boilerplate. It knows **nothing** about the consumer project the developer is working in.

So when a developer working on a Katlux-based Nuxt/Vue app asks *"add a status filter to the orders table and show the customer's tax ID"*, the AI first has to find out how that project is wired. It runs several searches and reads several full `.vue`, `.ts` and `.sql` files: pages, composables, `server/api` handlers, types and migrations. Only then does it write code.

This epic adds read-only project introspection to `@katlux/mcp` with four goals:

1. **Less token usage.** One tool call returns a compact structural map with exact `file:startLine-endLine` references. The AI then reads only the slices it needs, not whole files.
2. **Smaller context requirements.** Discovery output stays at hundreds of tokens instead of thousands of lines of source. Sessions last longer before hitting context limits, and smaller or local models become viable.
3. **Lower probability of hallucinations.** The AI works from facts extracted from the project (real component bindings, provider configs, API routes, table/column names) instead of guessing prop names, endpoints or columns.
4. **Fewer loops over a task.** Today's typical cycle is *write → typecheck/test fails because a field or endpoint was guessed wrong → grep → read more files → rewrite*. Having the full cross-stack picture on turn 1 makes single-pass completion much more likely.

> [!IMPORTANT]
> These benefits are **goals, not established facts**. They must be measured by the benchmark in [TASK-057-2](./TASK-057-2-introspection-token-benchmark-harness.md) and re-measured after every phase.

---

## 4. Scope & Framework Compatibility

- **Project-agnostic + works on `KatluxShowcase` itself.** Works on any external Nuxt/Vue project using Katlux **and** on the `KatluxShowcase` monorepo (`apps/showcase/`, `packages/katlux-*`).
- **Framework targets.** `@katlux/providers` works in any TS/JS web app. `@katlux/toolkit` and presets are Vue 3 / Nuxt based. The introspection targets **Nuxt (3/4, incl. `app/` dir and `apps/*` workspaces) and Vue 3 (`src/`) layouts**. Provider, server-route, SQL, ORM, and NoSQL analysis also works on plain TS/JS files.
- **Read-only & strictly RAM-only.** None of the introspection tools write to disk or create cache files; all workspace indexes live exclusively in the MCP server's Node.js process RAM.
- **Never walk `node_modules/` during indexing (Lazy On-Demand `.d.ts` Lookup Only).** `node_modules/` is never walked during cold/warm workspace scans (`0 ms` startup cost). Only when a project file explicitly imports a type/class from an external package (e.g., `@prisma/client` or `@company/shared-types`) and binds it to a Katlux provider/component (or the AI queries `target: '<TypeName>'`), the analyzer lazily reads **only** that package's entry `.d.ts` file (via `package.json` `"types"`/`"typings"`) to extract that single symbol's fields and caches it in RAM.
- **Bidirectional (Vice-Versa) Cross-Stack Graph.** Every relationship in the RAM graph stores both forward (`uses`) and reverse (`usedBy`) edges so the AI can query **top-down** (from a Page) or **bottom-up** (from a DB table, CSS class/token, component, or TS class/interface):
  - **Pages $\leftrightarrow$ Custom Components $\leftrightarrow$ Katlux `K*` Components**
  - **Pages & Components $\leftrightarrow$ Providers & Composables $\leftrightarrow$ API Routes $\leftrightarrow$ Database Objects (SQL Tables/Views, ORM Models, NoSQL Collections)**
  - **Pages & Components $\leftrightarrow$ Stylings (`<style>` blocks, `.scss`/`.css` files, CSS classes, `--k-*` design tokens, Preset overrides)**
  - **Classes / Interfaces / Types $\leftrightarrow$ Pages, Components, Providers, Services & API Routes**
  - **Files $\leftrightarrow$ `todo/` Tasks & On-Demand Git History (`includeGit: true`)**

---

## 5. Design Principles (Apply to Every Sub-task)

1. **Only do what grep can't do cheaply.** Agents already have grep and file search. The tool earns its place through semantic work: parsing Pug/HTML templates, linking *component → provider → API route → SQL/ORM/NoSQL table/collection*, and summarizing structure. General-purpose code indexing (every class/interface in the project) is out of scope, because grep and the editor's language server already cover it.
2. **Never present a guess as a fact.** Static analysis is sometimes wrong (dynamic URLs, providers passed via props, Nuxt layers, auto-imports, lazy/kebab component names). Every link and extracted fact carries a confidence label (see §4). A tool that states guesses as facts becomes a **new source of hallucinations**, which defeats the purpose of this epic.
3. **Progressive disclosure with hard caps.** `overview` gives a small summary first. Detail comes through `target` / scope queries. Every response has a size cap and a truncation hint that suggests the next query.
4. **Deterministic output.** Same project state → byte-identical output (stable sort by path, then line). This keeps responses friendly to AI client prompt caching and makes tests reliable.
5. **Secure by default.** Strict read confinement, a non-overridable secret denylist, and identifier-only SQL/NoSQL output. See [TASK-057-1](./TASK-057-1-workspace-scanner-foundation-and-read-security.md).
6. **Measured with `npx @katlux/toolkit tokens` (`ai-tokens.mjs`) & Vitest.** Token efficiency is verified automatically via `tokenEfficiency.spec.ts` and tracked across real sessions via `npm run ai:tokens` / `npm run ai:tokens:report` ([TASK-057-2](./TASK-057-2-introspection-token-benchmark-harness.md)).

---

## 6. Shared Output Contract

All `katlux_inspect_project` scopes use one compact text format by default (`format: 'json'` is available for programmatic use):

```text
[providers] composables/useOrders.ts
  L11-L24 ordersProvider = CAPIFlatServerDataProvider { pageSize: 25, idKey: 'orderId', cache: TTL, encryption: { key: <redacted> } }
    apiUrl resolved '/api/orders/list' -> server/api/orders/list.post.ts L1-L58
[providers] composables/useEntity.ts
  L8-L15 entityProvider = CAPIFlatServerDataProvider { pageSize: 10 }
    apiUrl dynamic `/api/${entity}` -> candidates: server/api/[entity].get.ts
… 37 more (truncated) — narrow with target:"orders"
```

**Confidence labels** (required on every cross-file link and on every fact derived by heuristics):

| Label | Meaning |
| :--- | :--- |
| `resolved` | Exact static match (string literal URL, same-file binding, explicit import). Must have **100% precision** in tests. |
| `inferred` | Best-effort match (name-based auto-import, param route, regex fallback parser, migration replay). |
| `dynamic` | Cannot be determined statically; candidates listed when available. |

**Caps:** a single response target is ≤ ~800 tokens. Results beyond the cap are truncated with a count and a suggested narrowing query.

---

## 7. Parser & Dependency Strategy

`@katlux/mcp` depends only on `@modelcontextprotocol/sdk` and `zod`:

- **Built-in zero-dependency scanners**: Use fast, deterministic single-pass scanners/tokenizers built directly into `@katlux/mcp` for `.vue` SFCs (both **Pug** indentation and **HTML** templates), TypeScript/JS declarations (`new C*DataProvider`, composables, imports, interfaces), `.sql` DDL, ORM models (Drizzle, Prisma, Kysely, TypeORM/Sequelize), and NoSQL schemas/queries (MongoDB/Mongoose, Firestore, Redis).
- **Never load compilers from `node_modules`**: Do not use `createRequire` to dynamically load compilers from the consumer's `node_modules`, and do not bundle heavy compilers into `@katlux/mcp`. This keeps cold scans sub-second and immune to package manager hoisting differences.

---

## 8. Tool Surface

- New tool **`katlux_inspect_project`**, registered as a separate tool and usable inside `katlux_batch`.
- **No `project:` prefix in `katlux_query`.** Consistent with the TASK-056 decision not to overload one tool with unrelated modes.
- Scopes are added per phase: `overview`, `stats`, `components`, `providers`, `slice` (phase 1) → `sql` (phase 2) → `presets`, `types` (phase 3).
- Terminal diagnostics CLI flag `npx @katlux/mcp --stats` (`npm run ai:mcp:stats`) prints the full workspace index & RAM memory report directly in the terminal.
- `katlux_validate_code` gains a `filePath` input ([TASK-057-4](./TASK-057-4-validate-code-filepath-and-line-diagnostics.md)).

---

## 9. Sub-tasks, Sub-Priorities & Recommended Execution Order (ROI-First)

Completing these MCP tasks **before** the remaining feature and technical-debt backlog in [`todo/INDEX.md`](../../../INDEX.md) acts as a force multiplier: it reduces discovery/output tokens and speeds up completion for [`DEBT-029`](./DEBT-029-audit-and-standardize-pure-update-event-contracts.md), [`DEBT-030`](./DEBT-030-comprehensive-component-and-provider-unit-test-suite.md), [`TASK-020`](../../../tasks/TASK-020-datatable-column-sorting-ui.md)–[`TASK-022`](../../../tasks/TASK-022-datatable-expandable-row-details.md), [`TASK-008`](../../../tasks/TASK-008-preset-visual-playground.md), and [`TASK-031`](./TASK-031-encrypted-range-queries-shadow-bucketing.md)–[`TASK-032`](./TASK-032-server-provider-encrypted-query-middleware.md).

### Sub-Priority Execution Table

| Execution Order | Sub-Priority | ID | Title | Why This Order (Token & Speed ROI) |
| :---: | :---: | :--- | :--- | :--- |
| **Step 1** | `P1-A (Immediate Win)` | [TASK-058](./TASK-058-mcp-scaffold-consolidation-and-compact-output.md) | ~~MCP Tool Consolidation, Schema Deduplication & Lossless Compact Output~~ `[CLOSED]` | Fastest win: immediately cuts `katlux_query` output tokens by ~35–40% (eliminating `JSON.stringify` bloat while preserving 100% of descriptions) and consolidates scaffolding schemas. |
| **Step 2** | `P1-B (Foundation)` | [TASK-057-1](./TASK-057-1-workspace-scanner-foundation-and-read-security.md) | ~~Read-only workspace scanner, read confinement, secret denylist, RAM-only cache & lazy `.d.ts` lookup~~ `[CLOSED]` | Required foundation for all file-reading and RAM indexing tools. |
| **Step 3** | `P1-C (Quick Win)` | [TASK-057-4](./TASK-057-4-validate-code-filepath-and-line-diagnostics.md) | ~~`katlux_validate_code` `filePath` input, preset contract validation & `@deprecated` line diagnostics~~ `[CLOSED]` | Stops the AI from outputting entire `.vue` files in tool arguments just to validate them; adds auto-detected preset component & token validation. |
| **Step 4** | `P1-D (Core MVP)` | [TASK-057-3](./TASK-057-3-inspect-project-mvp-components-providers-slice.md) | ~~`katlux_inspect_project`: `overview`, `stats`, `components` (+ stylings), `providers`, API linking & bidirectional `slice`~~ `[CLOSED]` | Delivers the core bidirectional graph (`Page ↔ Component ↔ Styling ↔ Provider ↔ API Route`) + `includeCode`, `includeGit`, `todo/` task linking, and `--stats` CLI. |
| **Step 5** | `P1-E (Presets & Types)` | [TASK-057-6](./TASK-057-6-introspection-orm-presets-and-katlux-types.md) | ~~Presets/tokens (`scope: 'presets'`), Classes/Types (`scope: 'types'`), ORM & NoSQL schemas~~ `[CLOSED]` | Promoted ahead of SQL DDL because `scope: 'presets'` and `'types'` directly accelerate `KatluxShowcase` tasks (`DEBT-029` `update:*` contract audit, `TASK-020..022` `KDatatable`, `TASK-008` Preset Playground). |
| **Step 6** | `P2-A (Database Layer)` | [TASK-057-5](./TASK-057-5-introspection-sql-and-server-data-layer.md) | ~~SQL DDL, embedded SQL, NoSQL collections & bidirectional route-to-DB linking (`scope: 'sql'`)~~ `[CLOSED]` | Completes the full database layer for external consumer apps and server middleware tasks (`TASK-032`). |
| **Step 7** | `P2-B (Verification)` | [TASK-057-2](./TASK-057-2-introspection-token-benchmark-harness.md) | ~~Token-efficiency integration (`ai-tokens.mjs`), fixture project & Vitest benchmark suite~~ `[CLOSED]` | The consumer fixture (`2.1`) validated unit tests; `tokenEfficiency.spec.ts` benchmark and `ai-tokens.mjs` tracking validate all scopes end-to-end. |

```mermaid
flowchart LR
  S1["Step 1: TASK-058\nCompact Output & Consolidation"] --> S2["Step 2: TASK-057-1\nRAM Scanner & Security"]
  S2 --> S3["Step 3: TASK-057-4\nvalidate_code filePath"]
  S2 --> S4["Step 4: TASK-057-3\nMVP inspect_project + Slice"]
  S4 --> S5["Step 5: TASK-057-6\nPresets, Types & ORM/NoSQL"]
  S5 --> S6["Step 6: TASK-057-5\nSQL & Embedded Queries"]
  S6 --> S7["Step 7: TASK-057-2\nai-tokens & Full Benchmark"]
```

---

## 10. Performance & Efficiency Targets (Validated by TASK-057-2)

| Metric | Target | Measured Result | Status |
| :--- | :--- | :---: | :---: |
| Discovery input tokens per benchmark scenario (tool vs. no-tool baseline) | ≥ 70% reduction | **70.4% – 92.3% reduction** | PASS |
| Tool calls / file reads per scenario | ≥ 50% reduction | **1 tool call replaces 3–7 file reads** | PASS |
| Single response size | ≤ ~800 tokens (hard cap with truncation hint) | **Bounded at MAX_TEXT_CHARS (3,400 chars)** | PASS |
| Precision of `resolved` links on fixture | 100% | **100%** | PASS |
| Recall of ground-truth locations on fixture | ≥ 90% | **100%** | PASS |
| Cold index of project | ≤ 3 s | **~16 ms** (fixture), **~788 ms** (Showcase) | PASS |
| Warm (cached) query | ≤ 50 ms | **< 1 ms** (fixture), **~31 ms** (Showcase) | PASS |

---

## 11. Epic Acceptance Criteria

- [x] All sub-tasks `TASK-057-1` … `TASK-057-6` closed.
- [x] Benchmark results recorded after phases 1, 2 and 3, with targets in §8 met or deviations documented.
- [x] No `resolved` link in the fixture test suite is wrong (precision = 100%).
- [x] No denylisted file content and no SQL literal values ever appear in any tool output (enforced by tests).
- [x] `npm run ai:check` reports 0 errors; `npm run ai:test` passes.

---

## 12. Subtasks

- [x] **TASK-057-01**: Read-Only Workspace Scanner Foundation, Read Confinement & Secret Denylist (`[x] CLOSED`)
- [x] **TASK-057-02**: Token-Efficiency Integration (`npx @katlux/toolkit tokens`), Fixture Consumer Project & Vitest Benchmarks (`[x] CLOSED`)
- [x] **TASK-057-03**: Phase 1 MVP: `katlux_inspect_project` — Overview, Components, Providers, API Linking & Slice (`[x] CLOSED`)
- [x] **TASK-057-04**: `katlux_validate_code`: `filePath` Input & Line-Numbered Diagnostics (`[x] CLOSED`)
- [x] **TASK-057-05**: Phase 2: SQL DDL, Embedded SQL, NoSQL Collections & Route-to-Database Linking (`scope: 'sql'`) (`[x] CLOSED`)
- [x] **TASK-057-06**: Phase 3: ORM & NoSQL Schemas, Presets & Tokens, Katlux-Related Types (`scope: 'presets' | 'types'`) (`[x] CLOSED`)

---

## 13. Acceptance Criteria

- [x] All sub-tasks `TASK-057-1` … `TASK-057-6` closed.
- [x] Benchmark results recorded after phases 1, 2 and 3, with targets in §8 met or deviations documented.
- [x] No `resolved` link in the fixture test suite is wrong (precision = 100%).
- [x] No denylisted file content and no SQL literal values ever appear in any tool output (enforced by tests).
- [x] `npm run ai:check` reports 0 errors; `npm run ai:test` passes.
