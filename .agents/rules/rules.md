# Antigravity Agent Rules

**Core Identity**: 
- **This is a UI toolkit.** All code written should be generic, reusable, and structured for a UI component library.
- **Strict Project Isolation & Confidentiality**: Never ever mention or reference any other user project, client repository, or internal application name in this codebase, documentation, commit messages, or comments. Katlux is an independent open toolkit.

**Component Development Standards (Toolkit, Presets, Blocks)**:
1. **Unit & Edge-Case Testing**:
   - Whenever a component is added, refactored, or modified (in `@katlux/toolkit`, presets, or blocks), create or update corresponding unit/edge-case tests to maintain high test coverage and prevent regressions.
   - **Per-Package `tests/` Layout & 1:1 Path Mirroring**: Place all package unit tests under `packages/<pkg>/tests/` (never inside `src/` or `services/`), mirroring the source directory structure 1:1 (e.g., `packages/katlux-toolkit/src/runtime/components/KModal.vue` -> `packages/katlux-toolkit/tests/runtime/components/KModal.spec.ts`; `packages/katlux-providers/services/client/CFlatClientDataProvider.ts` -> `packages/katlux-providers/tests/client/CFlatClientDataProvider.spec.ts`).
   - **Test File & Suite Naming**:
     - Primary unit/edge-case spec: `<SourceName>.spec.ts`.
     - Focused aspect spec (when splitting large suites): `<SourceName>.<aspect>.spec.ts` (e.g., `KDatatable.sorting.spec.ts`).
     - Cross-module / multi-unit integration specs: `packages/<pkg>/tests/integration/<Feature>.spec.ts`.
     - Outer suite block: always use `describe('<SymbolName>', () => { ... })` matching the exported component, class, or composable name.
2. **Accessibility (A11y) & WAI-ARIA**:
   - Components adhere to WAI-ARIA guidelines: correct ARIA roles (`role="dialog"`, `role="tablist"`, `role="grid"`, etc.), focus traps, keyboard navigation (`Enter`, `Space`, `Escape`), and accessible input clip states (never `display: none` for interactive form elements).
3. **Translation-First Labels & Clean Props Interface**:
   - User-facing UI text, `aria-label`s, placeholders, empty state messages, button labels, and JavaScript/TypeScript strings use internationalization translation functions (`t('...')` / `:aria-label="t('...')"`).
   - Avoid hardcoded English strings or static fallbacks (`|| ''`).
   - Do not bloat component props with extra label properties (e.g. `ariaLabel`, `prevAriaLabel`). Keep component API surfaces clean and unburdened.
4. **CSS Variables & Preset Selectors**:
   - Styling properties (colors, fonts, sizes, borders, border-radii, shadows, gaps, margins, paddings, transitions) use CSS variables (e.g. `var(--primary-500)`, `var(--border-radius-md)`, `var(--component-gap)`).
   - Avoid hardcoded static values for design tokens.
   - Preset root selectors use space-separated attribute selectors (`[data-preset~="preset-name"]`) rather than substring matching (`*=`).
   - Do not apply `!important` to preset theme rules to enable dynamic switching between active presets.
5. **No Inline Styling**:
   - Do not use inline styling (`style="..."` attributes) in template components. All styling is implemented within scoped CSS/SCSS blocks (`<style lang="scss" scoped>`) using semantic class names.
6. **No Deep Relative Imports (Use Defined Aliases)**:
   - Do not use deep relative imports (e.g., `../../../../composables/...`). Use defined framework or workspace module aliases (such as `#toolkit/composables/...`, `#toolkit/components/...`, etc.) for clean import paths.
7. **Zero-Import Standard**:
   - All `K*` components (`KDatatable`, `KModal`, etc.), `C*` provider classes (`CAPIFlatServerDataProvider`, `CFlatClientDataProvider`, etc.), and `E*` enums (`ECacheStrategy`, `EDataFilterOperator`) are globally auto-imported by the Nuxt module.
   - **DO NOT generate top-level import statements for Katlux components, providers, or enums in Vue SFC files.**
8. **Symbol Naming & File-Structure Hygiene**:
   - `C*` (PascalCase filename & export): **Concrete `class` only** (including static facade classes such as `CKeyManager` or `CWebCryptoStreamCipher`) — never use a `C*` name for a plain object or bag of functions.
   - `A*`: Abstract `class`; `I*`: `interface`; `T*`: `type` alias; `E*`: `enum`.
   - **Keep Class, Vue SFC & Runtime Files Focused (Centralized `types.ts`)**: Place **all** `I*` interfaces and `T*` / component `Props`/`Emits` type aliases (component props/emits, preset ref contracts, composable contracts, plugin/directive/util/hydration interfaces, and provider types) in the package's centralized types entry (`<package-root>/types.ts`, imported via `@katlux/<pkg>/types`, or `services/types/` where established) rather than defining `interface`, `type`, inline `interface Props`, inline `defineProps<{ ... }>`, inline `defineEmits<{ ... }>`, or multi-property inline object type literals inside `.vue` SFC `<script>` blocks, `src/**`, or `C*.ts` implementation files. Re-export shared component types from `*.logic.ts` if needed, and import them directly in `.global.vue` / `.vue` components. Helpers used only by a single class belong inside that class (`private` / `static` methods); helpers shared across multiple files belong in dedicated `camelCase` helper modules with named function exports (no `C*` prefix, no plain-object wrapper).

**Documentation & Synchronization Rules**:
- **Continuous Reference Sync (Mandatory Post-Update Gate)**: After **every** code, API, or behavior update — before marking any task `[x] CLOSED` — you MUST check and update all three documentation surfaces whenever relevant:
  1. **Showcase Documentation Pages** (`apps/showcase/pages/**`): Update API tables, notices, and code examples for any modified component, composable, or provider.
  2. **MCP Manifests & Generated Data** (`packages/katlux-mcp-helper/scripts/manifests/**`): Update the relevant manifest entries and run `npm --workspace=@katlux/mcp-helper run build:manifests` so MCP query tools stay in sync.
  3. **Skill Files** (`.agents/skills/**`): Update the relevant split skill file(s) (`katlux-components`, `katlux-providers`, `katlux-config`, `katlux-presets`, `katlux-tokens`) so package versions, APIs, design tokens, and behavior notes remain accurate.
- **No Internal Todo References in Public Artifacts**: NEVER mention internal `todo/` files or task/bug/debt/RFC identifiers (e.g., `TASK-XXX`, `BUG-XXX`, `DEBT-XXX`, `RFC-XXX`, `todo/tasks/...`) in documentation pages, MCP manifests/tools, skill files (`.agents/skills/**`), test files (descriptions or comments), or test filenames. Katlux users do not see internal `todo/` files; describe the feature, contract, or behavior directly instead.
- **Task Management & Token Optimization**:
  - **Single Centralized Location**: Keep **all** task and debt files unified in the root `todo/` directory (`todo/tasks/` and `todo/archive/`). Do not create scattered `todo` folders inside individual packages (`packages/*`).
  - **Task Tooling Mandate (`@katlux/mcp-workflow`)**: When the `@katlux/mcp-workflow` plugin is active in the MCP server, **NEVER** call `write_file` or `edit_file` directly on `todo/**` (`todo/INDEX.md` or `todo/tasks/*.md`). Always manage tasks through `katlux_workflow_init`, `katlux_workflow_task`, and `katlux_workflow_inspect`:
    - **Browse / Filter / Sort Tasks (Compact)**: Call `katlux_workflow_inspect` with `action: "list"` (supports `status`, `priority`, `milestone`, `relatedTask`, `component`, `type`, and `sortBy: "priority" | "id" | "status" | "milestone"`). It returns a token-efficient `ID: Title` list.
    - **Read Full Single-Task Spec**: Call `katlux_workflow_inspect` with `action: "get", id: "<ID>"` to load full task details, scope, and acceptance criteria for only the specific task being worked on.
  - **Archive Policy**: Do not read entire directories in `todo/archive/` in bulk. Use `katlux_workflow_inspect({ action: "archive", milestone })` or `action: "get", id: "<ID>"` when investigating historical tasks. When touching previously remediated areas, explicitly cross-check related archived tasks via `katlux_workflow_inspect({ action: "get" | "archive" })` so prior regressions and unmet closure criteria are audited rather than ignored.
  - **Step-by-Step Acceptance Criteria Verification**: Verify and check off each acceptance criterion **one by one** using `katlux_workflow_task` (`action: "update"`, `criteriaUpdates: [{ index, checked: true }]`) as each item is completed and verified—never leave criteria unchecked or check them off in bulk at the end. When the final criterion is verified and all required checks pass, send that final criterion update together with `notes`, `tokensSpent`, and `status: "[x] CLOSED"` in **one single** `katlux_workflow_task` call (`action: "update"` or `action: "transition"`) — batched in parallel with `git status -s` — instead of serial `update` → `transition` → `git status` turns (or update `todo/tasks/` and `todo/INDEX.md` consistently when running outside MCP).
  - **Session Scoping (Zero History Compounding)**: Complete one task or bug per conversation session. When a task is verified and closed, create a git commit/checkpoint and start a fresh session for the next task rather than compounding conversation trajectory tokens across unrelated epics.
  - **One Task = One Concern (Mandatory Task Splitting)**:
    - Every task or bug ticket MUST represent **one single concern**. Never bundle multiple unrelated audit findings or subsystem refactors into a single ticket when creating tasks.
    - Before starting implementation on an assigned task, if the ticket bundles multiple distinct concerns or will touch 15+ files across subsystems, **warn the user upfront** and propose splitting it into smaller single-concern tasks before mass-reading or editing files.
- **🛑 Systemic Architecture & Anti-"Whack-a-Mole" Standards**:
  - **Strict Feature Freeze**: No new feature development is permitted until all active defects (`BUG-063` through `BUG-084`) and technical debt items are resolved and verified.
  - **Dual-Case Testing (Positive + Negative Pairs)**: Every bug fix must include tests for both:
    1. The negative/boundary condition (verifying that the corrupted state or vulnerability is prevented/rejected).
    2. The adjacent/complementary positive condition (e.g. if fixing negative timezones, verify positive timezones; if fixing client-side provider search, verify server-side provider; if adding an in-memory cache, test cache invalidation on `update`, `delete`, `refresh`, and `setData`).
  - **Cache Invalidation Completeness**: Every caching layer (`_decryptedCache`, `deliveredRowsCache`, `_rowMap`, `_decryptedNodeMap`) MUST implement explicit invalidation hooks for all mutation operations (`update`, `delete`, `refresh`, `setData`, `setEncryption`, `setAPIUrl`). Never introduce or touch a cache without verifying its eviction lifecycle.
  - **Zero Assertion Silencing**: NEVER use conditional guards such as `if (await locator.isVisible().catch(() => false))` or remove `expect` assertions to make a failing test pass. If a test assertion fails, the underlying component or provider is broken and MUST be fixed directly.
- **True Verification Gates (Monorepo & CI Parity)**:
  - Before any task or bug can be marked `[x] CLOSED`:
    1. **Monorepo Compilation & Lint Parity**: `npm run ai:check` must pass cleanly across all monorepo targets (strict typechecks across root, `@katlux/toolkit`, `@katlux/providers`, `@katlux/mcp-core`, `@katlux/mcp-helper`, `@katlux/mcp-workflow`, `@katlux/showcase`, plus ESLint).
    2. **Full Unit Test Suite**: Run the full unit test suite (`npm run ai:test` without filters, not just a single targeted spec).
    3. **Affected E2E / BDD Suites**: Run affected Playwright E2E/BDD specs (`npm run ai:test:e2e`, `npm run ai:test:bdd`) whenever UI components, showcase pages, or user-visible flows are modified.
    4. **True Error Counts**: Never rely on truncated diagnostics. Investigate the full error count reported by `npm run ai:check`.
- **Mandatory Tool Gatekeeper & MCP-First Discipline**:
  - **🛑 STRICT `node_modules` PROHIBITION**: NEVER read, list, search, or inspect any file or directory inside `node_modules` (`node_modules/**`) via any file tool (`read_file`, `list_dir`, `find_by_name`, `grep_search`) or command tool (`run_command`, `ls`, `cat`, `find`, `grep`, `rg`, etc.). Resolve package versions, types, and APIs exclusively from workspace `package.json`/lockfiles or Katlux MCP tools (`katlux_query`, `katlux_inspect_project`).
  - **🛑 STRICT PROHIBITION**: NEVER execute shell commands containing `grep`, `egrep`, `rg`, `find`, or `git grep` via `run_command` for codebase search or symbol exploration. Emitting a raw grep or find command for codebase investigation is a strict rule violation.
  - **Pre-Tool Thinking Checkpoint**: In your reasoning before initiating any codebase lookup, you must explicitly verify:
    ```
    [Tool Selection Check]
    - Looking up component, prop, slot, provider, type, or token? -> call_mcp_tool(katlux, katlux_query)
    - Finding usages, routes, or exact line boundaries [Lstart-Lend]? -> call_mcp_tool(katlux, katlux_inspect_project)
    - Reading a file? -> MUST pass StartLine & EndLine from [Lstart-Lend] (never full-file read)
    - Shell grep/find needed? -> NO (strictly prohibited)
    ```
  - **Symbol / Component / Provider Lookup**: Call `call_mcp_tool` with `ServerName: "katlux"`, `ToolName: "katlux_query"`, e.g.:
    - `query: "component:KDatatable"`
    - `query: "provider:CTreeClientDataProvider"`
    - `query: "type:IDataProviderOptions"`
    - `query: "token:color"`
  - **Usages, Line Boundaries & Cross-Stack Traversal**: Call `call_mcp_tool` with `ServerName: "katlux"`, `ToolName: "katlux_inspect_project"`, e.g.:
    - `scope: "slice", target: "<symbol>", limit: 5, includeCode: true` — always pass a tight `limit` (e.g. `5–10`) to avoid barrel-import noise, and pass `includeCode: true` when inspecting a specific symbol so you get the code and `[Lstart-Lend]` in one call without a follow-up `read_file`.
    - `scope: "overview"` / `scope: "stats"` — project architectural summary.
  - **Bounded `read_file` Calls & Exact Cited Line Numbers (`StartLine` & `EndLine` Mandatory)**:
    - **Exact Cited Lines First**: Whenever a task description, compiler error, or test stack trace already cites line numbers (e.g. `file.ts:358-429` or `spec.ts:207`), read **ONLY that exact range (`±20–25` lines)**. NEVER sweep entire 600+ line files in 120–200 line chunks when exact line numbers are provided.
    - Otherwise, once `[Lstart-Lend]` is obtained from `katlux_inspect_project`, read the complete target function or block (`30–120 lines`) in **one single bounded `read_file` call**. NEVER call `read_file` without `StartLine` and `EndLine` on source or test files (>150 lines), and NEVER make multiple consecutive 30-line micro-reads or unbounded 800-line full-file reads.
  - **Consolidated `edit_file` Calls (Max 1–2 per File)**:
    - Plan all edits to a file upfront and combine adjacent hunks into **1–2 contiguous `edit_file` calls per file**. NEVER issue 5–10 separate single-hunk `edit_file` calls on the same file.
  - **Zero Post-Edit Re-Reads**: NEVER call `read_file` on a file you already read or just edited in the current session. Trust the `edit_file` response or check changes via `git diff <file>` (~50 tokens).
  - **Restricted `run_command` Scope**: `run_command` is reserved strictly for executing targeted tests (`npm run ai:test`), global checks (`npm run ai:check`), build scripts, and git operations.
- **AI-Condensed Testing & Diagnostics**:
  - **Targeted Tests During Incremental Edits**: During incremental edit loops, run unit tests on the exact test file affected using `npm run ai:test -- <test-file>` (or `-t "test name"`). For task closure, always run the full unfiltered `npm run ai:test`.
  - **Run `npm run ai:check` Only Once at the End**: Do not run full workspace type checks (`npm run ai:check`) repeatedly during incremental development. Run `npm run ai:check` once at the very end of the task after all edits pass to verify global compilation and lint integrity before closing.
  - **E2E / BDD Gate**: Do not run full Playwright E2E/BDD suites (`npm run ai:test:e2e`, `npm run ai:test:bdd`) on every minor edit, but run affected E2E/BDD specs before closing any task that modifies UI components, showcase pages, or user-visible flows.

Please refer to the Katlux skill files for specific APIs, styling guidelines, and best practices. **Load only the skill(s) relevant to your current task**:
- [katlux-config](../skills/katlux-config/SKILL.md) — project setup, packages, dev standards
- [katlux-components](../skills/katlux-components/SKILL.md) — UI component APIs
- [katlux-providers](../skills/katlux-providers/SKILL.md) — data management, providers, composables
- [katlux-presets](../skills/katlux-presets/SKILL.md) — preset system, theming, custom layouts
- [katlux-tokens](../skills/katlux-tokens/SKILL.md) — CSS custom properties and design tokens
