# [DEBT-016] Strict Type Safety: Eliminate `any` and `unknown` for AI Token Efficiency & Zero-Drift Contracts

- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/mcp`, `.agents/skills`, `@katlux/showcase`, `@katlux/providers`, `@katlux/toolkit`
- **Assignee**: Antigravity Agent

---

## 1. Context & Motivation

In AI-assisted engineering and automated agentic coding, **weak typing (`any` / unconstrained `unknown`) is a major driver of token waste and prompt bloat**:
1. **Context Bloat & Exploration Loops**: When an agent encounters `data: any` or `item: any`, it cannot infer the schema or object structure. It is forced to grep call sites, load sibling modules, inspect database seeds, or load extra documentation into its context window (wasting thousands of input tokens).
2. **Hallucination & Debugging Retries**: Untyped interfaces lead agents to guess property names (e.g., camelCase vs. snake_case, nullable vs. optional). When code fails at runtime with `TypeError: cannot read property of undefined`, the error loop requires multi-turn agent interactions, burning tens of thousands of tokens per session.
3. **MCP Tool Quality**: Katlux MCP tools (`katlux_get_component`, `katlux_get_provider`, `katlux_lookup_prop`, `katlux_get_encryption`) serve schema definitions to AI agents in real time. Returning `type: "any"` in tool outputs forces AI callers into guesswork instead of delivering instant, actionable contract clarity.

By enforcing strict type safety and eliminating `any` and loose `unknown` across AI skill files, MCP manifests, showcase documentation, and boundary interfaces, agents receive self-documenting contracts on the first attempt.

---

## 2. Scan Findings & Target Areas

### Area A: AI Skill Documentation (`.agents/skills/`)
The markdown files in `.agents/skills/` are loaded directly into agent system context. Over 70 instances of `any` currently exist across skill files:
- **`katlux-components/components/*.md`**:
  - `KCheckbox.md`: `v-model: any`, `value: any` &rarr; `boolean | string | number | (string | number)[]`
  - `KDatePicker.md`: `v-model: any`, `v-model:day: any` &rarr; `string | Date | number | [Date, Date]`
  - `KCombobox.md` / `KTreePicker.md`: `v-model: any`, `@update:modelValue: (val: any)` &rarr; `T | T[] | null`
  - `KDatatable.md`: `cellSlots: Record<string, any>`, `headerSlots: Record<string, any>`, `selectedRows: any[]`, `#cell-[field]: { row: any, value: any }` &rarr; `TDataRow[]`, `{ row: TRow, value: unknown }`
  - `KDataIterator.md`: `#row: { row: any, rowActions: any[] }` &rarr; `{ row: TRow, rowActions: IActionItem[] }`
  - `KBulkActions.md`: `selectedRows: any[]`, `unselectedRows: any[]`, `filter: any` &rarr; `TRow[]`, `IDataFilter | IDataFilterGroup`
  - `KGantt.md`: `taskMapping: any`, `v-model:task: any`, handler snippets `({ task, row }: { task: any, row: any })` &rarr; `IGanttTaskMapping`, `IGanttTask`
  - `KCompositeInput.md`: `selectionValue: any`, `inputValue: any`, event payloads &rarr; `string | number`, `unknown`
  - `KPieChart.md`, `KLineChart.md`, `KBarChart.md`, `KHeatMap.md`: `dataProvider: ADataProvider | any[]` &rarr; `ADataProvider<TRow> | TRow[]`
- **`katlux-providers/providers/*.md`**:
  - `CFlatClientDataProvider.md` / `CTreeClientDataProvider.md`: `setData(data: any[])`, `allData: Ref<any[]>`, `pageData: Ref<any[]>` &rarr; `setData(data: TRow[])`, `Ref<TRow[]>`
  - `RequestProvider.md`: `body: any`, `query: Record<string, any>`, `nuxtApp: any` &rarr; `TBody = unknown`, `Record<string, string | number | boolean | (string | number | boolean)[]>`, `NuxtApp`
  - `caching.md`: `caching strategy: 'MyCustom' as any`, `storage = new Map<string, ICacheEntry<any>>()` &rarr; `ECacheStrategy | string`, `ICacheEntry<T>`
  - `types.md`: `IDataResult: { rows: any[] }`, `ITreeNode: { data: any, id: any }` &rarr; `{ rows: TRow[] }`, `{ data: TRow, id: string | number }`
  - `useDataProvider.md`: `error: Ref<any>` &rarr; `Ref<Error | null>`

### Area B: Katlux MCP Server & Schemas (`packages/katlux-mcp/`)
- **`packages/katlux-mcp/src/index.ts`**:
  - Eliminate `args as any` casts on all 10 MCP tool dispatch handlers (`handleGetComponent`, `handleListComponents`, `handleGetProvider`, `handleListIcons`, `handleGetTokens`, `handleScaffold`, `handleValidateCode`, `handleCreatePreset`, `handleLookupProp`, `handleGetEncryption`).
  - Introduce typed parameter schemas / interfaces for each tool input.
- **`packages/katlux-mcp/src/data/*.manifest.json`**:
  - `components.manifest.json`: Replace `type: "any"` in props, slots, and events with precise TypeScript signatures (e.g. `KCombobox.modelValue`, `KDatatable.selectedRows`, `KDatePicker.modelValue`).
  - `providers.manifest.json`: Clean up method signatures from `(data: any) => Promise<any>` to `<T = unknown>(...) => Promise<T>`, `(nodeId: string | number) => void`, `(payload: IEncryptedPayload) => Promise<TRow>`.
  - `encryption.manifest.json`: Replace loose `any` signatures with `IEncryptedPayload`, `TDataRow`, `IEncryptionContext`, and typed error callbacks.
- **`packages/katlux-mcp/tests/`**:
  - Remove `(p: any) => p.name`, `(m: any) => m.name`, `(i: any) => i.message` in `tools.spec.ts` and `validator.spec.ts`.

### Area C: Showcase Documentation Pages & Reference Examples (`apps/showcase/`)
- **Showcase Doc Pages (`apps/showcase/pages/`)**:
  - `pages/providers/classes/CRSAEncryptionProvider.vue`: Replace `encrypt(data: any, ...)`, `decrypt(payload: any, ...)` in API documentation tables.
  - `pages/providers/classes/CKeyManager.vue`: Replace `algorithm?: any`, `deriveAuthAndEncryptionKeys(..., options?: any)`, `canonicalizeJson(value: any)` with concrete WebCrypto types (`AlgorithmIdentifier`, `RsaHashedKeyGenParams`, `AesKeyGenParams`, `Record<string, unknown>`).
  - `pages/providers/types/TDataRow.vue`: Align docs with modernized `TDataRow` definition.
  - `pages/blocks/charts/*.vue`: Replace `(item: any, index: number)` in documentation tables and event handlers with typed chart item interfaces.
  - `pages/presetting/starting/*.vue`: Replace `dataProvider: any`, `buttonClasses?: any` in guide snippets.
- **Showcase Server Reference Routes (`apps/showcase/server/`)**:
  - `server/api/exampleDataList.get.ts`, `treeDataList.get.ts`, `encryptedDataList.get.ts`: Type `resultData`, `rows`, and tree recursion parameters.
  - `server/utils/hash.ts`: Replace `generateETag(data: any)` with `generateETag(data: unknown)`.
  - `server/utils/memoryStorage.ts`: Type `encryptedSearchIndex` with concrete blind index store interface.
  - `server/api/encryptedDataList.spec.ts`: Clean up `mockEvent: any` and `result: any`.

### Area D: Core Provider & Toolkit Foundation Types
- **`packages/katlux-providers/services/types.ts`**:
  - `TDataRow = { [key: string]: any }` (preserved as fallback index signature with consumers opting into `<TRow>`).
  - `TDataProviderListener<T = unknown>` constrained generic.
  - `IRequestOptions`: `query?: Record<string, unknown>`, `context?: Record<string, unknown>`.
  - `IDataResult<T = unknown>`: Default to `unknown`.
- **`packages/katlux-toolkit/src/runtime/`**:
  - `useKatluxForm.ts`: Replace `any` in path helpers (`getByPath`, `setByPath`, `getValue`, `setValue`, `issue.path.map`) with constrained generics and `Record<string, unknown>`.
  - Component logic emitters (`useKToastLogic`, etc.): Replace `emit: any` with Vue 3 typed emits.
  - `useDataProvider.ts`: Type `rawProvider` and extractors.

---

## 3. Strict Typing Policy & Allowable Exceptions

To prevent regressing into loose typing while avoiding impossible architectural deadlocks, the following rules apply:

### Permitted Exceptions (Unavoidable Cases Only)
1. **`unknown` at System Boundaries**:
   - Ingestion of unvalidated external network payloads (`JSON.parse`, raw HTTP request bodies) before runtime schema validation (Zod / Valibot / StandardSchema).
   - Global error boundary catches (`catch (err: unknown)`), where any value can technically be thrown in JavaScript.
   - Standard Schema input values (`(value: unknown) => Result<Output>`).
2. **`any` (Restricted & Exceptional)**:
   - Untyped third-party library dependencies lacking `@types` or ambient declarations (must include a code comment: `// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Third-party untyped library: <lib-name>`).
   - Deep Vue/Nuxt internal runtime hooks where framework-provided typings are strictly untyped or cause infinite compiler recursion.

### Prohibited Patterns
- ❌ Using `any` or `Record<string, any>` as a shortcut for complex object schemas.
- ❌ Using `(item: any) => ...` in collection callbacks or component props.
- ❌ Documenting component props/events in skills or MCP manifests as `any`.
- ❌ Type-casting via `as any` to silence lint or compiler warnings.

---

## 4. Acceptance Criteria

- [x] **AI Skills Updated**:
  - [x] All 46 component files in `.agents/skills/katlux-components/components/` audited; all `any` replaced with concrete types, unions, or documented generics.
  - [x] All provider files in `.agents/skills/katlux-providers/providers/` audited; method signatures and reactive properties updated to `TRow` / concrete interfaces.
- [x] **MCP Server Modernized**:
  - [x] `packages/katlux-mcp/src/index.ts` tool handlers typed with input interfaces; zero `args as any`.
  - [x] `packages/katlux-mcp/src/data/*.manifest.json` updated with accurate, self-documenting TypeScript signatures.
  - [x] `packages/katlux-mcp/tests/` unit tests updated with typed callbacks.
- [x] **Showcase Documentation & Reference Code Cleaned**:
  - [x] Interactive docs in `apps/showcase/pages/` display exact type signatures in tables and sample code blocks.
  - [x] Showcase server endpoints (`exampleDataList`, `treeDataList`, `encryptedDataList`, `hash.ts`) fully typed.
- [x] **Core Types Upgraded**:
  - [x] `ACacheProvider`, `CAPIFlatClientDataProvider`, `CAPIFlatServerDataProvider`, `CAPITreeClientDataProvider`, `CAPITreeServerDataProvider` CRUD methods strictly typed with `TRow` and `unknown`.
  - [x] `TDataProviderListener` constrained to `T = unknown`.
  - [x] `useKatluxForm` helper functions typed without `any`.
- [x] **Zero Regressions & Verification**:
  - [x] Provider typecheck passes: `npm run typecheck:providers`
  - [x] MCP test suite passes: `npx vitest run packages/katlux-mcp` (39/39 passing)
  - [x] Toolkit test suite passes: `npx vitest run packages/katlux-toolkit` (296/296 passing)
  - [x] Server endpoint tests pass: `npx vitest run apps/showcase/server` (4/4 passing)

---

## 5. Verification

- **Lint / Scan Command**:
  ```bash
  # Check for remaining any in skills, MCP, and showcase docs
  grep -rn --include="*.md" --include="*.ts" --include="*.json" ": any" .agents/skills/ packages/katlux-mcp/
  ```
- **Typecheck**:
  ```bash
  npx vue-tsc --noEmit
  ```
- **Test Suite**:
  ```bash
  npm test -w packages/katlux-mcp
  npm run test
  ```
