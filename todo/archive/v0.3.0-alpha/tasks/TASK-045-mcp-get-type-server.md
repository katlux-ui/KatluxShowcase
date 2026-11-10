# [TASK-045] Domain-Atomic `types/` Modularization & `@katlux/mcp: katlux_get_type` On-Demand Type Serving

- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers`, `@katlux/mcp`, `@katlux/toolkit`
- **Assignee**: Antigravity Agent

---

## 1. Description

Provide a two-phase architecture to maximize token efficiency and eliminate type ambiguity for both AI pair programmers and human engineers:

### Phase 1: Explode Monolithic `types.ts` into Atomic `types/` Submodules
Monolithic type files (e.g. `packages/katlux-providers/services/types.ts`, `EncryptionProvider/types.ts`, `katlux-mcp/src/types.ts`) force AI agents and developers to ingest thousands of tokens (~2,500–3,500 tokens) even when only a single interface (such as `IDataFilter`, `ITreeNode`, or `ICacheEntry`) is needed. 

By exploding monolithic type files into domain-focused atomic files inside a `types/` directory (e.g. `types/data.ts`, `types/filter.ts`, `types/tree.ts`, `types/cache.ts`, `types/request.ts`), file reads become ultra-compact (~80–150 tokens, a 90%+ token reduction). A barrel re-export (`types/index.ts` and `types.ts`) ensures 100% backward compatibility with zero broken imports across packages and consumers.

### Phase 2: `katlux_get_type` MCP Tool for Instant Type Serving
Even beyond reading atomic files, the most token-efficient path for an AI agent is querying an on-demand MCP tool (`katlux_get_type`) that returns the exact compile-safe TypeScript contract in sub-millisecond time (~30–50 tokens) without opening files or loading documentation.

---

## 2. Tool Specification

### Tool Identifier: `katlux_get_type`

### Input Schema
```typescript
interface KatluxGetTypeArgs {
  /**
   * Name of the interface, type alias, or enum to look up.
   * Case-insensitive; supports exact and partial matching.
   * Examples: 'IDataFilter', 'IGanttTask', 'ECacheStrategy', 'ICacheQuotaOptions', 'TDataRow'
   */
  name: string

  /**
   * Optional package or domain category filter to narrow down results.
   */
  category?: 'providers' | 'encryption' | 'toolkit' | 'charts' | 'ecommerce' | 'all'
}
```

### Response Format
The tool returns an ultra-compact JSON object designed specifically for AI consumption:
```json
{
  "name": "IDataFilter",
  "kind": "interface",
  "package": "@katlux/providers",
  "importStatement": "import type { IDataFilter } from '@katlux/providers'",
  "definition": "export interface IDataFilter {\n  field: string\n  operator: EDataFilterOperator\n  value: unknown\n}",
  "description": "Atomic filter condition applied to DataProviders",
  "relatedTypes": ["EDataFilterOperator", "IDataFilterGroup"]
}
```

If a fuzzy query matches multiple items, the tool returns a concise disambiguation summary:
```json
{
  "matches": [
    { "name": "IDataFilter", "kind": "interface", "package": "@katlux/providers" },
    { "name": "IDataFilterGroup", "kind": "interface", "package": "@katlux/providers" }
  ],
  "hint": "Specify exact name to view full definition"
}
```

---

## 3. Implementation Plan

### Step 0: Explode Monolithic `types.ts` into Domain-Atomic Submodules
Break down large `types.ts` files into atomic domain files inside a `types/` directory, maintaining 100% backward compatibility via barrel re-exports:
1. **`packages/katlux-providers/services/types/`**:
   - `data.ts`: `TDataRow`, `IDataResult`, `ICompositeItem`, `ISetDataChunkedOptions`, `TDataProviderListener`, `TUnsubscribe`, `IDataProviderOptions`, `IDataProviderState`.
   - `filter.ts`: `IDataFilter`, `IDataFilterGroup`, `IDataSort`, `EDataFilterOperator`.
   - `tree.ts`: `ITreeNode`, `ITreeNodeStatic`, `ITreeFilterOptions`, `ITreePageResult`, `ITreeDataProviderOptions`.
   - `cache.ts`: `ECacheStrategy`, `ICacheEntry`, `ICacheQuotaOptions`, `ICookieCacheOptions`.
   - `request.ts`: `IRequestOptions`, `IRequestQueueOptions`, `IRequestQueueMetrics`.
   - `index.ts`: Barrel exporting all types; `packages/katlux-providers/services/types.ts` re-exports from `./types/index`.
2. **`packages/katlux-providers/services/EncryptionProvider/types/`**:
   - `envelope.ts`: `IEncryptedPayload`, `TEncryptedRow`, `IKeyDerivationOptions`, `EAsymmetricKeyAlgorithm`.
   - `context.ts`: `IEncryptionContext`, `IProviderEncryptionOptions`, `TKeyProvider`, `IKeyPair`, `IKeyManagerOptions`.
   - `security.ts`: `IDecryptErrorInfo`, `IDomainDerivedKeys`, `IEncryptedHeaderInfo`.
   - `index.ts`: Barrel export.
3. **`packages/katlux-mcp/src/types/`**:
   - `tools.ts`: Tool argument schemas (`IGetComponentOptions`, `IScaffoldOptions`, `IGetTypeOptions`, etc.).
   - `manifests.ts`: Manifest shapes (`IComponentManifest`, `IProviderManifest`, `IEncryptionManifest`, `ITypesManifest`).
   - `index.ts`: Barrel export.

### Step 1: Types Manifest (`packages/katlux-mcp/src/data/types.manifest.json`)
Create a pre-indexed manifest of all exported interfaces, types, and enums across Katlux packages:
- **`@katlux/providers`**:
  - `IDataFilter`, `IDataFilterGroup`, `EDataFilterOperator`
  - `TDataRow`, `IDataResult`, `ITreeNode`, `ICompositeItem`, `ISetDataChunkedOptions`
  - `ECacheStrategy`, `ICacheEntry`, `ICacheQuotaOptions`, `ICookieCacheOptions`
  - `IRequestOptions`, `TDataProviderListener`, `TUnsubscribe`
  - Cryptographic types: `IEncryptedPayload`, `IEncryptionContext`, `IDecryptErrorInfo`, `IDomainDerivedKeys`, `EAsymmetricKeyAlgorithm`
- **`@katlux/toolkit`**:
  - `KToastOptions`, `IKatluxFormOptions`, `StandardSchemaV1`
  - Preset and slot helper types
- **`@katlux/block-charts`**:
  - Chart series and data point types (`IChartPoint`, `ITimeSeriesPoint`, `IHeatMapData`)
- **`@katlux/block-ecommerce`**:
  - Product and cart entity interfaces

### Step 2: Automated AST Generator Script (`packages/katlux-mcp/scripts/generate-types-manifest.ts`)
Write an automated extraction script using TypeScript Compiler API (`ts.createSourceFile`) or structured manifest compilation that parses exported declaration files across packages and writes out `types.manifest.json`. This ensures the manifest never drifts from code.
- Add npm script: `npm run build:types-manifest -w packages/katlux-mcp`.

### Step 3: MCP Tool Handler & Server Wiring
- In `packages/katlux-mcp/src/index.ts`:
  - Register `katlux_get_type` in the `tools` array with description and inputSchema.
  - Implement `handleGetType(args: IGetTypeOptions)` handler with case-insensitive and prefix matching.
  - Wire handler into tool execution switch statement.

### Step 4: IDE Configuration & Manifest Registration
- Add `katlux_get_type.json` schema to `/home/cagatay/.gemini/antigravity-ide/mcp/katlux/`.
- Update `packages/katlux-mcp/README.md`.

### Step 5: Test Suite
- Add unit tests in `packages/katlux-mcp/tests/tools.spec.ts`:
  - Exact match lookup (`name: 'IDataFilter'`) returns correct definition and import.
  - Case-insensitive lookup (`name: 'idatafilter'`).
  - Fuzzy lookup returning candidates.
  - Category filtering (`category: 'providers'`).
  - Unknown type handling (returns clean not-found message).

---

## 4. Acceptance Criteria

- [x] Explode monolithic `types.ts` into atomic `types/` submodules across packages with barrel re-exports and zero broken imports.
- [x] `packages/katlux-mcp/src/data/types.manifest.json` generated containing core types from `@katlux/providers` and `@katlux/toolkit`.
- [x] Tool `katlux_get_type` registered in MCP tool list and responds to `CallToolRequestSchema`.
- [x] Token budget verified: single type query response is under 100 tokens.
- [x] Automated generation/validation script in place for `types.manifest.json`.
- [x] 100% test pass in `packages/katlux-mcp/tests/tools.spec.ts` and `packages/katlux-providers`.
- [x] Zero `any` or untyped casts in tool handler.

---

## 5. Verification

- **MCP Test Suite**:
  ```bash
  npm test -w packages/katlux-mcp
  ```
- **Typecheck**:
  ```bash
  npx vue-tsc --noEmit
  ```
