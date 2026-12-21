# With vs Without Katlux: Standardized A/B Token Benchmark Suite

This specification defines a reproducible A/B benchmark protocol and standardized prompt suite for measuring AI coding assistant efficiency **Without Katlux (Plain Vue / Nuxt)** versus **With Katlux (`@katlux/toolkit` + `@katlux/providers` + Katlux MCP)**.

Measurements are computed directly from recorded IDE session transcripts (Antigravity, Claude Code, Cursor, or Codex CLI) using `katlux-tokens --compare <baseline> <katlux>`.

---

## 1. Fair Comparison & Experimental Controls

To keep A/B comparisons objective and reproducible across runs:

1. **Identical Model & Reasoning Tier**: Use the exact same model, temperature, and thinking/reasoning configuration for both arms.
2. **Cold Fresh Sessions**: Start every task in a new conversation with zero prior turns or warm prompt caches from unrelated work.
3. **Matched Starting Workspaces**:
   - **Arm A — Baseline (Without Katlux)**: Clean Nuxt 3 + TypeScript + Vue 3 starter repository with mock Nitro server routes and Vitest configured, without `@katlux/*` packages or Katlux MCP servers.
   - **Arm B — With Katlux (+ MCP)**: Identical Nuxt 3 + TypeScript + Vitest starter repository with `@katlux/toolkit`, `@katlux/providers`, `@katlux/mcp-core`, and `@katlux/mcp-helper` configured via `npx @katlux/toolkit@alpha katlux-ai-init --all`.
4. **Equivalent Functional Bar**: Both arms must pass the same automated typecheck (`nuxi typecheck` / `vue-tsc`) and smoke/unit assertions covering the task's acceptance requirements (accessibility, pagination/filtering, validation, loading/empty/error states, and theming).
5. **Same Measurement Command**: Compare the finished Arm A and Arm B transcripts with `katlux-tokens --compare`.

---

## 2. Metrics Collected (`--compare <baseline> <katlux>`)

| Metric | How It Is Measured | Why It Matters |
| :--- | :--- | :--- |
| **Cumulative Input Tokens** | Sum of API-billed input context tokens across every model turn (native IDE usage fields when recorded, or step-by-step compounding fallback). | Captures $O(T^2)$ multi-turn context-window growth; smaller MCP tool payloads and fewer turns compound dramatically. |
| **Output Tokens** | Assistant code, reply, and tool-call argument tokens (excluding thinking/reasoning blocks). | Reflects boilerplate generation volume; reusable Katlux primitives reduce generated code. |
| **Reasoning Tokens** | Separated `thinking` / `reasoning` tokens (from native reasoning blocks or native `reasoning_output_tokens` / `thinking_tokens`). | Isolates hidden chain-of-thought overhead from visible code/reply output. |
| **Turn Count** | Model round-trips (`PLANNER_RESPONSE` turns) required to reach a passing implementation. | Fewer round-trips directly reduce wall-clock latency and cumulative context compounding. |
| **MCP Calls** | Total Katlux MCP invocations (`katlux_inspect_project`, `katlux_validate_code`, `katlux_query`, `katlux_scaffold`, etc.). | Verifies Arm B actively uses MCP discovery/validation while Arm A remains `0`. |
| **Touched LOC** | Lines written or replaced across workspace source/test files (excluding IDE internal brain/log artifacts). | Measures code footprint and maintenance surface created per task. |

---

## 3. Standardized Benchmark Task Suite

Run each task below in a fresh session for both **Arm A (Baseline)** and **Arm B (With Katlux + MCP)**. Replace only the bracketed workspace constraint line per arm.

### Task B1: Server-Backed Orders Datatable with Filtering, Sorting & Bulk Actions

**Shared Functional Prompt:**
> Build `/orders` in this Nuxt 3 TypeScript app backed by `/api/orders` (server pagination, status filter, search query, and sorting).
> Requirements:
> 1. Display an orders table with columns: Order ID, Customer, Status, Total, and Created Date, defaulting to 25 rows per page.
> 2. Add a debounced search input, status filter (`all`, `pending`, `paid`, `shipped`, `cancelled`), and sortable Total / Created Date columns.
> 3. Support multi-row checkbox selection with a contextual bulk-action bar to mark selected orders as `shipped`.
> 4. Handle loading, empty, and error states cleanly with accessible keyboard navigation and write Vitest unit tests verifying filtering and bulk selection state.
> 5. Run typecheck and Vitest until passing.
>
> *Arm A constraint:* Implement using plain Vue 3 / Nuxt 3 components and composables without adding external UI component libraries.
> *Arm B constraint:* Implement using Katlux UI components and DataProviders (`katlux_query` / `katlux_validate_code` / `katlux_inspect_project` via MCP).

---

### Task B2: Validated Multi-Field Onboarding Form

**Shared Functional Prompt:**
> Build `/onboarding` in this Nuxt 3 TypeScript app with a responsive multi-field customer onboarding form.
> Requirements:
> 1. Fields: Full Name (required, min 2 chars), Phone Number (masked input), Country (searchable combobox over 150+ countries), Preferred Start Date (date picker), and Terms Acceptance (required checkbox).
> 2. Display inline validation errors on blur and submit, block submission until valid, and show a confirmation banner on success.
> 3. Ensure full keyboard operability and ARIA labeling, and add Vitest tests covering validation failures and valid submission.
> 4. Run typecheck and Vitest until passing.
>
> *Arm A constraint:* Build with plain Vue 3 / Nuxt 3 primitives without third-party UI libraries.
> *Arm B constraint:* Build with Katlux UI form components and validation directives using Katlux MCP tools.

---

### Task B3: Encrypted Client-Side Cache & Offline Draft Store

**Shared Functional Prompt:**
> Implement a client-side encrypted draft persistence utility and composable `useEncryptedDrafts` in Nuxt 3.
> Requirements:
> 1. Encrypt draft payloads at rest in browser storage using AES-GCM (`Web Crypto API`) with a configurable key and TTL expiration.
> 2. Support `saveDraft`, `loadDraft`, `removeDraft`, and `rotateEncryptionKey` across existing stored records.
> 3. Add Vitest unit tests covering encryption round-trip, expired TTL eviction, and key rotation.
> 4. Run typecheck and Vitest until passing.
>
> *Arm A constraint:* Implement from scratch using standard Web Crypto / browser storage APIs.
> *Arm B constraint:* Implement using `@katlux/providers` (`AEncryptedClientProvider` / cache providers / encryption helpers) via Katlux MCP.

---

### Task B4: Multi-Chart Analytics Dashboard with Runtime Theme Switching

**Shared Functional Prompt:**
> Build `/analytics` in this Nuxt 3 TypeScript app with three interactive visualizations and live theme switching.
> Requirements:
> 1. Render a monthly revenue Line chart, a category breakdown Bar chart, and a channel share Pie/Donut chart inside a responsive dashboard grid alongside KPI summary cards.
> 2. Add a runtime theme switcher toggling between Light, Dark, and High-Contrast CSS token presets without page reload.
> 3. Add Vitest tests verifying chart rendering and runtime theme preset switching, then run typecheck and Vitest until passing.
>
> *Arm A constraint:* Implement with plain Vue 3 SVG/Canvas components and custom CSS variables.
> *Arm B constraint:* Implement with Katlux chart components (`KLineChart`, `KBarChart`, `KPieChart`), layout primitives, and runtime presets via Katlux MCP.

---

### Task B5: Cross-Stack Feature Extension (API Route + Composable + UI)

**Shared Functional Prompt:**
> Extend the existing `/orders` feature in this Nuxt 3 TypeScript repository to support a `priority` field (`normal` | `express` | `vip`).
> Requirements:
> 1. Update the shared TypeScript interface, `/api/orders` server filter/response contract, data composable/provider bindings, and `/orders` table column + filter control.
> 2. Add/update Vitest tests verifying `priority` filtering end-to-end.
> 3. Run typecheck and Vitest until passing.
>
> *Arm A constraint:* Explore the codebase with standard file tools and update plain Vue/Nuxt code.
> *Arm B constraint:* Use `katlux_inspect_project` (`slice`, `components`, `types`), `katlux_query`, and `katlux_validate_code` via MCP.

---

## 4. Reproducible Execution & Comparison Commands

### Step 1: Run Arm A and Arm B and record session IDs or transcript paths

List recent sessions for your IDE to grab the two session IDs or indices:

```bash
# Antigravity (default)
npx @katlux/toolkit@alpha katlux-tokens -p 1

# Claude Code / Cursor / Codex
npx @katlux/toolkit@alpha katlux-tokens --ide claude-code -p 1
npx @katlux/toolkit@alpha katlux-tokens --ide cursor -p 1
npx @katlux/toolkit@alpha katlux-tokens --ide codex -p 1
```

### Step 2: Run `--compare <baseline> <katlux>`

```bash
# Compare by conversation index or ID prefix
npx @katlux/toolkit@alpha katlux-tokens --compare 2 1
npx @katlux/toolkit@alpha katlux-tokens --compare <baseline-id> <katlux-id> --ide claude-code

# Compare directly by transcript file or session directory path
npx @katlux/toolkit@alpha katlux-tokens --compare ./benchmarks/arm-a.jsonl ./benchmarks/arm-b.jsonl

# Export Markdown comparison table to token-comparison.md
npx @katlux/toolkit@alpha katlux-tokens --compare <baseline> <katlux> --md --save
```

### Example Output

```markdown
| Metric | Baseline (Without Katlux) | With Katlux (+ MCP) | Delta | Change |
| :--- | :---: | :---: | :---: | :---: |
| Cumulative Input Tokens | 148.2k | 34.6k | -113.6k | -76.7% |
| Output Tokens | 12.4k | 3.8k | -8.6k | -69.4% |
| Reasoning Tokens | 18.1k | 5.2k | -12.9k | -71.3% |
| Turn Count | 19 | 6 | -13 | -68.4% |
| MCP Calls | 0 | 4 | +4 | +100.0% |
| Touched LOC | 412 | 94 | -318 | -77.2% |
```
