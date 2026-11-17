# [TASK-077] Katlux MCP Audit Fixes: Remove 12 Deprecated Legacy Tools, Fix False-Positive Indexing, Cap Single-File Slice Depth & Sync Configs

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High / Token Efficiency, Accuracy & Hygiene)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp-helper` (`packages/katlux-mcp-helper`), `@katlux/mcp-core` (`packages/katlux-mcp-core`), `@katlux/mcp-workflow` (`packages/katlux-mcp-workflow`), `@katlux/toolkit` (`packages/katlux-toolkit/bin/ai-init.mjs`), `apps/showcase` (`apps/showcase/pages/mcp/index.vue`), `.agents/mcp_config.json`, `.agents/skills/`, `scripts/publish/versioningAndPlans.mjs`
- **Related Tasks**: `[TASK-071]`, `[TASK-072]`, `[TASK-073]`, `[TASK-074]`, `[TASK-075]`, `[DEBT-038]`
- **Assignee**: Unassigned

---

## 1. Objective

Resolve all post-implementation audit findings and token leaks across `@katlux/mcp-core`, `@katlux/mcp-helper`, `@katlux/mcp-workflow`, and CLI/IDE configurations:

1. **Remove all 12 deprecated legacy MCP tools from `@katlux/mcp-helper`'s MCP surface (`ListTools` & `CallTool`)**, leaving **only** the 3 canonical Helper tools (`katlux_query`, `katlux_scaffold`, `katlux_validate_code`), saving ~1,800–2,200 system-prompt schema tokens per session and eliminating tool-selection ambiguity.
2. **Wire component category/list queries (`component:all`, `component:<category>`) into `katlux_query`** before removing `katlux_list_components` so zero capability is lost.
3. **Fix stale `packages/katlux-mcp/bin/katlux-mcp.mjs` entrypoint references** in `.agents/mcp_config.json` and `packages/katlux-toolkit/bin/ai-init.mjs` so IDEs and `katlux-ai-init` point to `packages/katlux-mcp-core/bin/katlux-mcp-core.mjs`.
4. **Fix false-positive workspace indexing bugs**:
   - Exclude `kind === 'test'` files from `readyWorkarounds` in `handleOverview` so unit test fixture `@workaround` strings do not appear as real project workarounds.
   - Strip code comments before matching `new C*DataProvider(...)` in `providerAnalyzer.ts` and skip MCP internal `scaffold/` template-generator files in `katluxEnricher.ts` so `[overview]` and `[slice]` only report real application providers (53 instead of 148).
   - Cap `scope: 'slice'` BFS graph traversal to 1 hop when `directFileMatches.size === 1` and confine package traversal to the seed file's own workspace package so querying a single file inside `packages/*` does not bleed into 40+ unrelated files via `index.ts`.
5. **Align `@katlux/mcp-workflow` parser & `INDEX.md` sync with the canonical `KatluxShowcase` markdown format** (`# [TASK-XXX] Title`, backtick-wrapped statuses, numbered H2 headings, and the 6-column `todo/INDEX.md` table).
6. **Add `@katlux/mcp-core` to `CORE_PACKAGES`** in `scripts/publish/versioningAndPlans.mjs`.

---

## 2. Deliverables & Architecture (Strict Anti-Hallucination Implementation Guide)

> [!IMPORTANT]
> **CRITICAL ANTI-HALLUCINATION GUARDRAILS FOR THE IMPLEMENTING AGENT**:
> 1. **DO NOT DELETE internal helper implementation files in `packages/katlux-mcp-helper/src/tools/`** (`getComponent.ts`, `listComponents.ts`, `getProvider.ts`, `listIcons.ts`, `getTokens.ts`, `lookupProp.ts`, `getEncryption.ts`, `getType.ts`, `createPreset.ts`, `scaffoldPresetComponent.ts`, `scaffold/components.ts`, `scaffold/providers.ts`) and **DO NOT remove their exported TypeScript functions (`handleGetComponent`, `handleCreatePreset`, etc.) from `packages/katlux-mcp-helper/src/index.ts` (`L102-L116`)**.
>    - **Why**: `handleQuery` (`packages/katlux-mcp-helper/src/tools/query.ts` `L10-L16`, `L212-L271`) and `handleScaffold` (`packages/katlux-mcp-helper/src/tools/scaffold/index.ts`) call those internal TypeScript functions directly as their underlying engines, and unit tests (`tools.presets.spec.ts`, `scaffoldPresetComponent.spec.ts`) import those functions directly.
>    - **What "removing deprecated tools" strictly means**: Remove the 12 deprecated MCP tool schema objects from `KATLUX_HELPER_TOOLS` in `packages/katlux-mcp-helper/src/toolDefinitions.ts` (`L127-L284`) AND remove the 12 deprecated `case 'katlux_...':` branches from `dispatchHelperTool` in `packages/katlux-mcp-helper/src/index.ts` (`L45-L68`).
> 2. **Follow bounded `read_file` rules**: Use the exact `[Lstart-Lend]` ranges documented below.

---

### 2.1 Remove 12 Deprecated MCP Tools & Wire `handleListComponents` into `katlux_query` (`@katlux/mcp-helper`)

1. **`packages/katlux-mcp-helper/src/tools/query.ts` (`[L1-L326]`)**:
   - At `L10-L17`, import `handleListComponents` from `./listComponents.js`:
     ```ts
     import { handleListComponents } from './listComponents.js'
     ```
   - Define the valid component categories constant:
     ```ts
     const COMPONENT_CATEGORIES = new Set(['form', 'data', 'layout', 'navigation', 'feedback', 'charts', 'ecommerce'])
     ```
   - In `detectDomain(rawQuery: string)` (`L66-L181`):
     - When `trimmed.toLowerCase() === 'components'` or `COMPONENT_CATEGORIES.has(trimmed.toLowerCase())`, return `{ domain: 'component', value: trimmed }`.
   - In `handleQuery(args: IKatluxQueryArgs)` (`L216-L218`), update `case 'component':`:
     - Check if `valueLower` (`value.trim().toLowerCase()`) is `'all'`, `'list'`, `''`, or in `COMPONENT_CATEGORIES`:
       - If `COMPONENT_CATEGORIES.has(valueLower)`, call `handleListComponents({ category: valueLower as any, query: args.filter })`.
       - Else if `valueLower === 'all' || valueLower === 'list' || valueLower === ''`, call `handleListComponents({ category: args.filter && COMPONENT_CATEGORIES.has(args.filter.toLowerCase()) ? (args.filter.toLowerCase() as any) : undefined, query: args.filter && !COMPONENT_CATEGORIES.has(args.filter.toLowerCase()) ? args.filter : undefined })`.
       - Otherwise, keep existing behavior: `subResult = handleGetComponent({ name: value, filter: args.filter })`.
   - In `packages/katlux-mcp-helper/src/tools/formatters/compactQueryFormatter.ts`:
     - Verify that when `domain === 'component'` and `data` is an array or `{ count, components }` (output of `handleListComponents`), `formatCompactQuery` formats it cleanly (or returns compact lines listing each component name, category, and description).

2. **`packages/katlux-mcp-helper/src/toolDefinitions.ts` (`[L127-L284]`)**:
   - Delete lines `L127-L283` containing the 12 deprecated tool schema definitions:
     - `katlux_get_component`
     - `katlux_list_components`
     - `katlux_get_provider`
     - `katlux_list_icons`
     - `katlux_get_tokens`
     - `katlux_lookup_prop`
     - `katlux_get_encryption`
     - `katlux_get_type`
     - `katlux_scaffold_component`
     - `katlux_scaffold_provider`
     - `katlux_create_preset`
     - `katlux_scaffold_preset_component`
   - `KATLUX_HELPER_TOOLS` must contain **only** `katlux_query`, `katlux_scaffold`, and `katlux_validate_code` (3 tools total).

3. **`packages/katlux-mcp-helper/src/index.ts` (`[L37-L72]`)**:
   - Update `dispatchHelperTool(name: string, args: Record<string, unknown>): IMcpToolResult | null` so it only handles `'katlux_query'`, `'katlux_scaffold'`, and `'katlux_validate_code'`, returning `null` for all other tool names:
     ```ts
     export function dispatchHelperTool(name: string, args: Record<string, unknown>): IMcpToolResult | null {
     	switch (name) {
     		case 'katlux_query':
     			return handleQuery(args as unknown as IKatluxQueryArgs)
     		case 'katlux_scaffold':
     			return handleScaffold(args as unknown as IUnifiedScaffoldOptions)
     		case 'katlux_validate_code':
     			return handleValidateCode(args as unknown as IValidateCodeArgs)
     		default:
     			return null
     	}
     }
     ```
   - Keep the named function exports at the bottom of `packages/katlux-mcp-helper/src/index.ts` (`L102-L116`) intact for programmatic/test consumers.

4. **Update Helper Unit Tests**:
   - **`packages/katlux-mcp-helper/tests/tools.query-and-batch.spec.ts` (`[L12-L97]` & `[L265-L366]`)**:
     - In `describe('katlux_batch')` (`L12-L97`): Replace legacy sub-tool calls (`katlux_get_type`, `katlux_lookup_prop`, `katlux_scaffold_component`, `katlux_get_component`) with canonical `katlux_query` (`query: 'type:IDataFilter'`, `query: 'prop:KDatatable.virtualScroll'`, `query: 'component:KButton'`) and `katlux_scaffold` (`kind: 'component', component: 'KCombobox', variant: 'remote-search'` and `kind: 'component', component: 'KDatatable', density: 'minimal' | 'full'`).
     - Add a unit test under `describe('katlux_query')` verifying `handleQuery({ query: 'component:all' })` and `handleQuery({ query: 'component:form' })` list components via `handleListComponents`.
     - In `describe('MCP Server Tool Consolidation & Schema Deduplication')` (`L265-L366`):
       - Update the `tools/list` test (`L266-L308`) to assert that `result.tools` registers **only the 5 canonical Core + Helper tools**: `['katlux_query', 'katlux_scaffold', 'katlux_validate_code', 'katlux_batch', 'katlux_inspect_project']` and that **none** of the 12 deprecated tool names appear in `toolNames`.
       - Replace the `dispatches legacy tool calls` test (`L339-L365`) with a negative & positive test verifying that calling removed legacy tools (`katlux_scaffold_component`, `katlux_get_component`) via `tools/call` throws `Unknown tool: ...`, while calling `katlux_scaffold` (`kind: 'component'`) and `katlux_query` (`query: 'component:KButton'`) succeeds.
   - **`packages/katlux-mcp-helper/tests/scaffoldPresetComponent.spec.ts` (`[L301-L325]`)**:
     - Update the `katlux_batch Integration` test (`L302-L324`) to invoke `tool: 'katlux_scaffold'` with `args: { kind: 'preset-component', component: 'KButton', density: 'minimal', writeToDisk: false }` instead of `tool: 'katlux_scaffold_preset_component'`.

---

### 2.2 Fix Stale MCP Entrypoint Paths & Remove Deprecated Tool References in Docs/CLI

1. **`.agents/mcp_config.json` (`[L1-L10]`)**:
   - Change `"args": ["packages/katlux-mcp/bin/katlux-mcp.mjs"]` to `"args": ["packages/katlux-mcp-core/bin/katlux-mcp-core.mjs"]`.

2. **`packages/katlux-toolkit/bin/ai-init.mjs` (`[L240-L265]` & `[L425-L435]`)**:
   - At `L430`: Change:
     ```js
     const localMcpPath = resolve(projectRoot, 'packages/katlux-mcp-core/bin/katlux-mcp-core.mjs')
     ```
   - At `L258`: Update the scaffolded `.agents/rules/rules.md` bullet from `(\`katlux_get_component\`, \`katlux_get_provider\`, \`katlux_get_tokens\`)` to `(\`katlux_inspect_project\`, \`katlux_query\`, \`katlux_scaffold\`, \`katlux_validate_code\`)`.

3. **`.agents/skills/KATLUX_INDEX.md` (`[L11-L24]` & `[L37-L44]`)**:
   - Remove the 3 table rows (`L18-L20`) listing `katlux_get_component / katlux_lookup_prop / katlux_list_components`, `katlux_get_provider / katlux_get_encryption / katlux_get_type`, and `katlux_list_icons / katlux_get_tokens / katlux_create_preset / katlux_scaffold_preset_component`.
   - On `L13` and `L39`, include `'tests'` in the `katlux_inspect_project` scopes list (`overview`, `stats`, `components`, `types`, `sql`, `slice`, `diff`, `tests`).
   - On `L40-L41`, replace `katlux_get_component`, `katlux_get_provider`, `katlux_list_icons`, and `katlux_get_tokens` with `katlux_query` (`component:Name`, `provider:Name`, `icon:Name`, `token:Category`).

4. **`.agents/skills/katlux-presets/SKILL.md` (`[L36-L45]`)**:
   - Update `Option B: Model Context Protocol (MCP) Tool` from `katlux_create_preset` to `katlux_scaffold` with `{ "kind": "preset", "name": "cyber-brand", "base": "modern" }`.

5. **`apps/showcase/pages/mcp/index.vue` (`[L38-L45]`)**:
   - On `L40`, remove `, 12 legacy lookup tools` so the description reads:
     `p.pkg-desc Katlux-specific toolkit plugin adding #[code katlux_query], #[code katlux_scaffold], #[code katlux_validate_code], and the Katlux AST enricher (#[code providers] &amp; #[code presets] scopes).`

---

### 2.3 Fix False-Positive Workarounds & Provider Indexing (`@katlux/mcp-core` & `@katlux/mcp-helper`)

1. **Exclude Test Files from `readyWorkarounds` in `[overview]` (`packages/katlux-mcp-core/src/tools/inspectProject/overviewAndStats.ts` `[L50-L68]`)**:
   - In the `for (const [relPath, record] of index.files.entries())` loop (`L50`), add:
     ```ts
     if (record.facts.kind === 'test') continue
     ```
     right at the start of the loop body (note: keep `kind === 'todo'` so task markdown files with `- **Wait For Package**:` gates are still surfaced).

2. **Strip Comments & Skip Scaffold Template Files in Provider Extraction (`packages/katlux-mcp-helper`)**:
   - In **`packages/katlux-mcp-helper/src/analyzers/providerAnalyzer.ts` (`[L52-L85]`)**:
     - Before running `providerHeadRegex` (step 2, `L76`), create a comment-stripped copy of `content` (`codeOnlyContent`) that replaces `//...` and `/*...*/` comments with spaces (preserving `\n` line numbers so `lineStart`/`lineEnd` remain 100% accurate) while leaving string literals intact, and run `providerHeadRegex` against `codeOnlyContent`. This prevents comments like `// const ordersProvider = new CAPIFlatServerDataProvider(...)` (`providerAnalyzer.ts:74`) from matching themselves.
   - In **`packages/katlux-mcp-helper/src/analyzers/katluxEnricher.ts` (`[L23-L65]`)**:
     - Do not extract application `facts.providers` from internal MCP package implementation files (`relPath.startsWith('packages/katlux-mcp-')` or `relPath.includes('/tools/scaffold/')`). This prevents the 95 code-generation template snippets inside `packages/katlux-mcp-helper/src/tools/scaffold/**` from polluting `[overview]` and `[providers]` counts when inspecting the monorepo.

---

### 2.4 Cap `scope: 'slice'` BFS Depth for Single-File Queries & Confine Package Traversal (`@katlux/mcp-core`)

1. **`packages/katlux-mcp-core/src/tools/inspectProject/sliceCollector.ts` (`[L327-L395]`)**:
   - **Package Confinement**:
     - Replace the boolean `targetIsInWorkspacePkg` (`L331-L335`) with a set of matched workspace package prefixes (`allowedPkgPrefixes: Set<string>`):
       - For each prefix in `workspacePkgPrefixes`, include it in `allowedPkgPrefixes` if `targetLower.startsWith(prefix.toLowerCase())` or any `seedFile` starts with `prefix`.
       - `isBlockedWorkspacePkg(filePath)` returns `true` if `filePath` is in a workspace package prefix that is **not** in `allowedPkgPrefixes`.
   - **Single-File Depth Cap**:
     - When `directFileMatches.size === 1` (the caller passed a specific file path or unique filename like `"overviewAndStats.ts"` or `"packages/katlux-mcp-core/src/index.ts"`), set `const MAX_SLICE_DEPTH = 1` (instead of `4`).
     - This ensures querying a single file returns that file plus its immediate 1-hop dependencies (`uses`) and immediate callers (`usedBy`), rather than walking 4 hops through `index.ts` across the entire package.

---

### 2.5 Enforce Strict Status Enum, Auto-Generated Task ID/Filename on `create`, and Canonical Repo Format in `@katlux/mcp-workflow`

1. **Forbid AI-Supplied `id` on `action: 'create'` & Auto-Generate ID + Filename (`packages/katlux-mcp-workflow`)**:
   - **`packages/katlux-mcp-workflow/src/types.ts` (`[L1-L15]`)**:
     - Keep `CANONICAL_TASK_STATUSES = ['[ ] TODO', '[~] IN PROGRESS', 'PAUSED (Feature Freeze)', '[x] CLOSED'] as const`.
     - Expand `TASK_PREFIXES` (`L13`) to support all 4 prefixes:
       ```ts
       export const TASK_PREFIXES = ['TASK', 'BUG', 'DEBT', 'RFC'] as const
       ```
   - **`packages/katlux-mcp-workflow/src/toolDefinitions.ts` (`[L41-L45]` & `[L96-L100]`)**:
     - Update `id` description (`L43`) to: `'Task ID (e.g. "TASK-072") for existing tasks. Forbidden on action="create" (auto-generated); required for update/transition/archive.'`
     - Update `prefix` enum (`L44`) to `['TASK', 'BUG', 'DEBT', 'RFC']`.
     - Ensure `status` (`L96-L100`) strictly uses `enum: [...CANONICAL_TASK_STATUSES]`.
   - **`packages/katlux-mcp-workflow/src/indexManager.ts` (`[L80-L92]`)**:
     - Update `allocateNextTaskId(root: string, prefix: TTaskPrefix = 'TASK'): string` signature to accept `'TASK' | 'BUG' | 'DEBT' | 'RFC'`, scanning both `loadActiveTasks(root)` and `loadArchiveEntries(root)` for the max numeric ID matching `prefix` and returning `${prefix}-${String(maxNum + 1).padStart(3, '0')}`.
   - **`packages/katlux-mcp-workflow/src/tools/workflowTask.ts` (`[L38-L56]` & `[L122-L155]`)**:
     - In `WorkflowTaskSchema` (`L42`), update `prefix: z.enum(['TASK', 'BUG', 'DEBT', 'RFC']).optional()`.
     - In `handleWorkflowTask` under `if (args.action === 'create')` (`L122-L155`):
       - **Reject AI-supplied `id`**: If `args.id !== undefined && args.id.trim() !== ''`, immediately return an error:
         ```ts
         if (args.id !== undefined && args.id.trim() !== '') {
         	return errorResult(
         		'Validation error: "id" must not be provided for action="create". Task ID and filename (<ID>-<slug>.md) are allocated automatically from "prefix" and "title".'
         	)
         }
         ```
       - Always allocate the ID and filename automatically:
         ```ts
         const id = allocateNextTaskId(root, args.prefix || 'TASK')
         const fileName = `${id}-${slugifyTitle(args.title)}.md`
         ```
     - **Strict Status Validation (`L82-L84`, `L131-L134`, `L259-L263`, `L290-L293`)**:
       - Only the exact 4 strings in `CANONICAL_TASK_STATUSES` (`'[ ] TODO'`, `'[~] IN PROGRESS'`, `'PAUSED (Feature Freeze)'`, `'[x] CLOSED'`) are accepted in `create`, `update`, and `transition`. Any other status string (e.g. `'TODO'`, `'Open'`, `'WIP'`, `'Done'`, `'Frozen'`) is rejected with `isError: true`.

2. **Update `@katlux/mcp-workflow` Unit Tests (`packages/katlux-mcp-workflow/tests/workflow.spec.ts` `[L72-L188]`)**:
   - In `it('rejects duplicate IDs, invalid statuses, ...')` (`L72-L148`):
     - Remove `id: 'TASK-010'` from the initial `action: 'create'` call (`L75-L84`) so it auto-allocates `TASK-001`.
     - Replace the old duplicate-ID test (`L87-L97`) with a negative test verifying that passing `id: 'TASK-010'` on `action: 'create'` is rejected with `'must not be provided for action="create"'`.
     - Update the subsequent `transition` and `update` calls in that test (`L99-L147`) to target `id: 'TASK-001'`.
   - In `it('archives closed tasks, ...')` (`L150-L188`):
     - Remove `id: 'TASK-020'` from `action: 'create'` (`L154-L162`) so it auto-allocates `TASK-001`, and update the subsequent `archive` and `transition` calls (`L164-L187`) to use `TASK-001` (`todo/archive/sprint-02/TASK-001-ship-telemetry.md`).

3. **`packages/katlux-mcp-workflow/src/parser.ts` (`[L191-L300]`)**:
   - **H1 Heading (`L196-L205`)**: Match both `# [TASK-077] Title` and `# TASK-077: Title`:
     ```ts
     const idTitleMatch = h1Text.match(/^\[?((?:TASK|DEBT|BUG|FEAT|RFC)-\d+(?:-\d+)?)\]?\s*(?:[:\-–—]\s*|\s+)(.+)$/i)
     ```
   - **Backtick-Wrapped Metadata Values (`L216-L253`)**: Strip surrounding backticks (e.g. `` `[ ] TODO` `` -> `[ ] TODO`) in `extractMeta` before checking `CANONICAL_STATUS_SET` so `- **Status**: \`[ ] TODO\`` and `- **Status**: \`[x] CLOSED\`` are recognized as canonical without format warnings, while any non-canonical status string in a file is still flagged as `INVALID_STATUS` by `doctor`.
   - **Canonical Section Headings (`L269-L298`)**:
     - Treat numbered headings `1. Objective` / `Objective` as valid `problem` sections without pushing a `formatIssues` warning.
     - Treat `2. Deliverables & Architecture` / `2. Scope & Requirements` / `Deliverables & Architecture` / `Scope & Requirements` as valid `scope` sections without pushing a `formatIssues` warning.
     - Treat `3. Acceptance Criteria` / `Acceptance Criteria` as valid `acceptanceCriteria` sections without pushing a `formatIssues` warning.

4. **`packages/katlux-mcp-workflow/src/indexManager.ts` (`[L152-L205]`)**:
   - In `syncTodoIndex`, check if `todo/INDEX.md` already contains the 6-column table header `| ID | Status | Target Milestone | Component / Package | Title | Spec File |`.
   - If the 6-column table is present, update/insert rows in that 6-column format (`| \`[ID]\` | \`Status\` | \`Milestone\` | \`Package\` | Title | [ID](tasks/...) |`) in place rather than appending a second 4-column `## Active Task Queue` table at the bottom of `todo/INDEX.md`.

---

### 2.6 Add `@katlux/mcp-core` to `CORE_PACKAGES` in Release Tooling

1. **`scripts/publish/versioningAndPlans.mjs` (`[L6]` & `[L136-L147]`)**:
   - On `L6`: Update `CORE_PACKAGES`:
     ```js
     export const CORE_PACKAGES = new Set(['@katlux/providers', '@katlux/toolkit', '@katlux/mcp-core'])
     ```
   - In `isDependentOnPackage` (`L137-L147`), add:
     ```js
     if (upstreamName === '@katlux/mcp-core') {
     	return pkg.name === '@katlux/mcp-helper' || pkg.name === '@katlux/mcp-workflow'
     }
     ```

---

## 3. Acceptance Criteria

- [x] **Positive (`KATLUX_HELPER_TOOLS` & `ListTools` Pruning)**: `KATLUX_HELPER_TOOLS` exports exactly 3 tools (`katlux_query`, `katlux_scaffold`, `katlux_validate_code`); a server created with Core + Helper lists 5 tools (`katlux_query`, `katlux_scaffold`, `katlux_validate_code`, `katlux_batch`, `katlux_inspect_project`), and with Core + Helper + Workflow lists 8 tools.
- [x] **Negative (Removed Legacy Tool Rejection)**: Calling any of the 12 removed tool names (`katlux_get_component`, `katlux_list_components`, `katlux_get_provider`, `katlux_list_icons`, `katlux_get_tokens`, `katlux_lookup_prop`, `katlux_get_encryption`, `katlux_get_type`, `katlux_scaffold_component`, `katlux_scaffold_provider`, `katlux_create_preset`, `katlux_scaffold_preset_component`) via `dispatchHelperTool` returns `null` (and throws `Unknown tool` in Core's `CallToolRequestSchema`).
- [x] **Positive (`katlux_query` Component Listing)**: `handleQuery({ query: 'component:all' })` and `handleQuery({ query: 'component:form' })` succeed and return the component list via `handleListComponents`.
- [x] **Positive & Negative (`[overview]` Workarounds Isolation)**: `handleInspectProject({ scope: 'overview' })` on the monorepo does **not** include `@workaround` annotations from `*.spec.ts` test files, while still reporting `@workaround` annotations from non-test source/todo files.
- [x] **Positive & Negative (Provider Extraction Hygiene)**: `analyzeProviders` does not match `new C*DataProvider(...)` inside `//` or `/* */` comments, and `katluxEnricher` does not index scaffold template strings in `packages/katlux-mcp-helper/src/tools/scaffold/**` as workspace providers.
- [x] **Positive & Negative (Single-File `slice` Depth Cap)**: `handleInspectProject({ scope: 'slice', target: 'overviewAndStats.ts' })` only traverses 1 hop from `overviewAndStats.ts` and does not pull in unrelated analyzers like `i18nAnalyzer.ts` or `componentAnalyzer.ts`.
- [x] **Positive & Negative (Auto-Generated Task ID & Filename on `create`)**: `handleWorkflowTask({ action: 'create', prefix: 'TASK' | 'BUG' | 'DEBT' | 'RFC', title: '...' })` automatically generates the next sequential ID across `todo/tasks/` and `todo/archive/**` and derives the filename `<ID>-<slug>.md`; passing `id` on `action: 'create'` is rejected with `isError: true`.
- [x] **Positive & Negative (Strict Status String Enum)**: `handleWorkflowTask` only accepts the exact 4 strings in `CANONICAL_TASK_STATUSES` (`'[ ] TODO'`, `'[~] IN PROGRESS'`, `'PAUSED (Feature Freeze)'`, `'[x] CLOSED'`) and rejects any other status string (`'TODO'`, `'Open'`, `'Done'`, `'WIP'`, `'Frozen'`) with `isError: true`.
- [x] **Positive (Workflow Parser & Index Compatibility)**: `parseTaskMarkdown` parses `todo/tasks/TASK-077-*.md` (`# [TASK-077] ...`, `- **Status**: \`[ ] TODO\``, `## 1. Objective`, `## 2. Deliverables & Architecture`, `## 3. Acceptance Criteria`) with `legacyFormat === false` and `formatIssues.length === 0`.
- [x] **Config & CLI Hygiene**: `.agents/mcp_config.json` and `packages/katlux-toolkit/bin/ai-init.mjs` (`L430`) point to `packages/katlux-mcp-core/bin/katlux-mcp-core.mjs`.
- [ ] `npm run build:packages`, `npm run ai:test`, and `npm run ai:check` pass cleanly across all monorepo targets.

---

## 4. Verification

- `npm run ai:test -- packages/katlux-mcp-helper/`
- `npm run ai:test -- packages/katlux-mcp-core/`
- `npm run ai:test -- packages/katlux-mcp-workflow/`
- `npm run ai:check`

