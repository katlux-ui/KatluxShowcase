# [TASK-057-2] Token-Efficiency Integration (`npx @katlux/toolkit tokens`), Fixture Consumer Project & Vitest Benchmarks

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High / Proves the Epic's Value)`
- **Parent Epic**: `[TASK-057]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-057-mcp-project-introspection-epic.md)
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp` & `@katlux/toolkit` (`packages/katlux-toolkit/bin/ai-tokens.mjs`, `packages/katlux-mcp/tests/fixtures/consumer-nuxt-app/`, `packages/katlux-mcp/tests/tokenEfficiency.spec.ts`)
- **Assignee**: Unassigned

---

## 1. Why

The epic is justified by *less token usage, smaller context, fewer hallucinations and fewer loops*. Rather than inventing a brand-new standalone benchmark CLI, we leverage our existing **`npx @katlux/toolkit tokens`** (`npm run ai:tokens` / [`packages/katlux-toolkit/bin/ai-tokens.mjs`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/bin/ai-tokens.mjs)) alongside an automated Vitest token-efficiency test suite.

---

## 2. Deliverables

### 2.1 Fixture consumer project: `packages/katlux-mcp/tests/fixtures/consumer-nuxt-app/`
A small, realistic Nuxt + Katlux app used by unit and token-efficiency tests of TASK-057-1/3/4/5/6:
- 4–6 pages, mixing **Pug** and **HTML** templates; kebab-case (`<k-datatable>`) and `LazyK*` usages; a page receiving a provider via **props**.
- Composables with providers: static `setAPIUrl('/api/orders/list')`, dynamic `` setAPIUrl(`/api/${entity}`) ``, one with `encryption: { key: '...' }` (to verify redaction), plus Katlux composable usage.
- `server/api/**` routes: method suffixes (`list.post.ts`), params (`[id].get.ts`), catch-all (`[...slug].ts`), `index.ts`, plus `server/routes/**`.
- `types/*.ts` with row interfaces/enums used by providers.
- Database layer samples: `database/migrations/*.sql` (CREATE + ALTER), a seed file with INSERT values containing a fake secret, embedded SQL in a server handler, plus ORM (Drizzle/Prisma) and NoSQL (Mongoose/MongoDB collection) samples.
- A local preset with one component override and custom `--k-*` tokens.
- Security probes: `.env` with a fake secret, a `.gitignore`d folder.

> [!WARNING]
> The fixture must be excluded from the root Nuxt app, the root typecheck (`ai:check`), and test discovery globs, so its files are never treated as real project code. The symlink-escape probe is created at test runtime in `os.tmpdir()`, not committed.

### 2.2 Upgrade `npx @katlux/toolkit tokens` (`packages/katlux-toolkit/bin/ai-tokens.mjs`)
- Track MCP tool calls in session transcripts (specifically `katlux_inspect_project` and `katlux_validate_code`) so `npm run ai:tokens` and `npm run ai:tokens:report` show how much `VIEW_FILE` and `GREP_SEARCH` token consumption drops week-over-week across `KatluxShowcase` and external projects.
- Reuse `estimateTokens` (`Math.ceil(chars / 3.75)`) from `ai-tokens.mjs` as the standard token estimator.

### 2.3 Automated Vitest Token-Efficiency Suite (`packages/katlux-mcp/tests/tokenEfficiency.spec.ts`)
Test 5 realistic scenarios against both the **fixture project** and **`KatluxShowcase` itself**:
- **S1**: "Add a status filter to the orders table."
- **S2**: "Show the customer's tax ID as a new column in the orders table (end-to-end)."
- **S3**: "Which API route and DB table/collection back the products tree?"
- **S4**: "Change the phone mask in the refund modal."
- **S5**: "Which preset overrides KButton and which tokens does it change?"
- **S6 (`KatluxShowcase` dogfooding)**: "Inspect the `datatable` page slice (`apps/showcase/pages/components/datatable.vue` ↔ `CAPIFlatClientDataProvider` ↔ `apps/showcase/server/api/exampleDataList.get.ts`)."

For each scenario, assert:
- **Discovery token reduction ≥ 70%**: `estimateTokens(toolOutput + targetSlices) <= 0.30 * estimateTokens(fullFilesReadInBaseline)`.
- **Precision of `resolved` links = 100%** and **Recall ≥ 90%** of ground-truth locations.

---

## 3. Acceptance Criteria

- [x] Fixture project committed and excluded from root build, typecheck and test globs.
- [x] `packages/katlux-toolkit/bin/ai-tokens.mjs` tracks MCP introspection calls alongside `VIEW_FILE` / `GREP_SEARCH`.
- [x] `tokenEfficiency.spec.ts` runs automatically inside `npm run ai:test`, testing both the consumer fixture and `KatluxShowcase`.
- [x] `npm run ai:check` 0 errors; `npm run ai:test` passes.

---

## 4. Benchmark Execution Results (Measured via Vitest & ai-tokens)

| Scenario / Metric | Baseline Tokens | Tool Discovery Tokens | Measured Token Reduction | Target Reduction | Precision | Recall |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **S1**: Status filter in orders table | 1,533 | 322 | **79.0%** | ≥ 70% | 100% | 100% |
| **S2**: Tax ID column end-to-end slice | 2,465 | 707 | **71.3%** | ≥ 70% | 100% | 100% |
| **S3**: Products tree API & MongoDB collection | 2,144 | 572 | **73.3%** | ≥ 70% | 100% | 100% |
| **S4**: Refund modal phone mask input | 1,227 | 316 | **74.2%** | ≥ 70% | 100% | 100% |
| **S5**: Preset KButton override & tokens | 1,270 | 376 | **70.4%** | ≥ 70% | 100% | 100% |
| **S6**: KatluxShowcase datatable slice | 11,501 | 890 | **92.3%** | ≥ 70% | 100% | 100% |
| **Cold Indexing (Fixture / Showcase)** | — | — | **~16 ms / ~788 ms** | ≤ 3,000 ms | — | — |
| **Warm Query (RAM Cached)** | — | — | **< 1 ms / ~31 ms** | ≤ 50 ms | — | — |
| **Secret Redaction & Security** | — | — | **0 leaks** | 0 leaks | 100% | 100% |


