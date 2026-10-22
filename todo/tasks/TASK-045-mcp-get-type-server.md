# [TASK-045] @katlux/mcp: `katlux_get_type` Tool for On-Demand TypeScript Interface & Type Serving

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/mcp`
- **Assignee**: Unassigned

---

## 1. Description

Provide an ultra-compact, on-demand TypeScript interface and type serving tool in `@katlux/mcp` (`katlux_get_type`). 

Currently, when an AI agent needs the definition of a core type or DTO (such as `IDataFilter`, `ITreeNode`, `IGanttTask`, `ICacheEntry`, `IRequestOptions`, `ECacheStrategy`, `IEncryptedPayload`), it has to either:
1. Ingest an entire multi-thousand-token source file (e.g. `packages/katlux-providers/services/types.ts`, ~3,500 tokens), or
2. Ingest multi-page skill markdown files (~800 to 1,500 tokens), or
3. Guess property names and data shapes, leading to hallucinations, runtime bugs, and multi-turn debugging cycles.

By introducing `katlux_get_type`, an AI can perform a single targeted tool call (~40–80 tokens) and receive the exact, compile-safe TypeScript contract in sub-millisecond time.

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

### Step 2: Automated AST Generator Script (`scripts/generate-types-manifest.ts`)
Write an automated extraction script using the TypeScript Compiler API (`ts.createSourceFile`) that parses exported declaration files (`types.ts`, `*.d.ts`) across packages and writes out `types.manifest.json`. This ensures the manifest never drifts from code.
- Add npm script: `npm run build:types-manifest -w packages/katlux-mcp`.
- Hook into the monorepo build pipeline (`npm run build`).

### Step 3: MCP Tool Handler & Server Wiring
- In `packages/katlux-mcp/src/index.ts`:
  - Register `katlux_get_type` in the `tools` array with description and inputSchema.
  - Implement `handleGetType(args: KatluxGetTypeArgs)` handler with case-insensitive and prefix matching.
  - Wire handler into tool execution switch statement.

### Step 4: IDE Configuration & Manifest Registration
- Add `katlux_get_type.json` schema to `/home/cagatay/.gemini/antigravity-ide/mcp/katlux/`.
- Update `packages/katlux-mcp/README.md` and `apps/showcase/server/routes/ai-reference/index.ts` to document `katlux_get_type`.

### Step 5: Test Suite
- Add unit tests in `packages/katlux-mcp/tests/tools.spec.ts`:
  - Exact match lookup (`name: 'IDataFilter'`) returns correct definition and import.
  - Case-insensitive lookup (`name: 'idatafilter'`).
  - Fuzzy lookup returning candidates.
  - Category filtering (`category: 'providers'`).
  - Unknown type handling (returns clean not-found message).

---

## 4. Acceptance Criteria

- [ ] `packages/katlux-mcp/src/data/types.manifest.json` generated containing core types from `@katlux/providers` and `@katlux/toolkit`.
- [ ] Tool `katlux_get_type` registered in MCP tool list and responds to `CallToolRequestSchema`.
- [ ] Token budget verified: single type query response is under 100 tokens.
- [ ] TypeScript build generator script created to rebuild `types.manifest.json` from source definitions.
- [ ] 100% test pass in `packages/katlux-mcp/tests/tools.spec.ts`.
- [ ] Zero `any` or untyped casts in tool handler.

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
