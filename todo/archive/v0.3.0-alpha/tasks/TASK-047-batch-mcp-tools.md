# [TASK-047] @katlux/mcp: Batch Tool Invocation & Array Input for Extreme AI Token Efficiency

- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/mcp`
- **Assignee**: Antigravity Agent

---

## 1. Description

Reduce AI context ingestion costs, eliminate multi-turn conversational latency, and prevent hallucinations by introducing two complementary batching layers in `@katlux/mcp`:

1. **Native Array Input for Atomic Tools** (`katlux_get_type`):
   Allows fetching multiple interfaces, types, or enums in a single call (e.g. `name: ['IDataFilter', 'ECacheStrategy', 'TDataRow']`). Returns an array of type definitions without forcing JSON nesting overhead.
2. **Universal Heterogeneous Batch Tool** (`katlux_batch`):
   Allows executing multiple disparate MCP tool queries in a single request/response cycle (e.g., fetching 1 type, looking up 1 prop, and retrieving 1 component scaffold snippet simultaneously).

### The Problem Solved
Currently, when an AI agent needs 3–5 pieces of information before editing or generating code, it makes 3–5 sequential tool calls across 3–5 conversational turns. In each turn, the entire conversation history (often 10k–30k tokens) is resent to the model.
- **5 sequential calls** with a 15k context window = **75,000 input tokens** + 8–10 seconds of roundtrip latency.
- **1 batch call** = **15,000 input tokens** + 1 second of latency (an **~80% token reduction and 85% latency reduction**).

---

## 2. Tool Specifications

### Tool 1 Enhancement: `katlux_get_type` (Array Input Support)

Update `katlux_get_type` input schema:
```typescript
interface KatluxGetTypeArgs {
  /**
   * Name or array of names of interfaces, types, or enums to inspect.
   * Can be a single string ('IDataFilter') or array of strings (['IDataFilter', 'ECacheStrategy', 'ITreeNode']).
   */
  name: string | string[]

  /** Optional category filter */
  category?: 'providers' | 'encryption' | 'toolkit' | 'charts' | 'ecommerce' | 'all'
}
```

* **Output Format**:
  - If a single `name` string is provided, returns the standard single type object (100% backward compatible).
  - If an array of names is provided, returns:
    ```json
    {
      "results": [
        {
          "name": "IDataFilter",
          "kind": "interface",
          "package": "@katlux/providers",
          "importStatement": "import type { IDataFilter } from '@katlux/providers'",
          "definition": "...",
          "description": "..."
        },
        {
          "name": "ECacheStrategy",
          "kind": "enum",
          "package": "@katlux/providers",
          "importStatement": "import { ECacheStrategy } from '@katlux/providers'",
          "definition": "...",
          "description": "..."
        }
      ],
      "notFound": []
    }
    ```

---

### Tool 2: `katlux_batch` (Universal Heterogeneous Batching)

A meta-tool that executes an array of sub-tool calls in memory and returns aggregated results in a single turn.

* **Tool Name**: `katlux_batch`
* **Input Schema**:
  ```typescript
  interface KatluxBatchCall {
    tool: 
      | 'katlux_get_type'
      | 'katlux_get_component'
      | 'katlux_lookup_prop'
      | 'katlux_get_provider'
      | 'katlux_get_tokens'
      | 'katlux_list_icons'
      | 'katlux_scaffold_component'
      | 'katlux_scaffold_provider'
      | 'katlux_scaffold'
      | 'katlux_validate_code'

    /** Tool-specific arguments object */
    args: Record<string, unknown>
  }

  interface KatluxBatchArgs {
    /** List of tool calls to execute sequentially in memory */
    calls: KatluxBatchCall[]
  }
  ```

* **Output Format**:
  ```json
  {
    "total": 3,
    "successful": 3,
    "failed": 0,
    "results": [
      {
        "tool": "katlux_get_type",
        "status": "success",
        "data": { "name": "IDataFilter", "kind": "interface", "definition": "..." }
      },
      {
        "tool": "katlux_lookup_prop",
        "status": "success",
        "data": { "component": "KDatatable", "prop": "virtualScroll", "type": "boolean", "default": "false" }
      },
      {
        "tool": "katlux_scaffold_component",
        "status": "success",
        "data": "<template lang=\"pug\">\nKCombobox(...)\n</template>"
      }
    ]
  }
  ```

---

## 3. Implementation Steps

1. **Update `katlux_get_type`**:
   - In `packages/katlux-mcp/src/tools/getType.ts`:
     - Allow `name` to be `z.union([z.string(), z.array(z.string().min(1))])`.
     - Handle array lookups and return consolidated responses with zero overhead.
2. **Implement `katlux_batch`**:
   - In `packages/katlux-mcp/src/tools/batch.ts`:
     - Parse `calls` array using Zod schema.
     - Dispatch to existing tool handlers (`handleGetType`, `handleGetComponent`, `handleLookupProp`, `handleScaffoldComponent`, etc.).
     - Aggregate responses cleanly without throwing unhandled exceptions.
3. **Register in `packages/katlux-mcp/src/index.ts`**:
   - Add `katlux_batch` to `ListToolsRequestSchema` and `CallToolRequestSchema`.
   - Update `packages/katlux-mcp/src/types/tools.ts` with `IKatluxBatchArgs`.
4. **Unit Test Suite**:
   - In `packages/katlux-mcp/tests/tools.spec.ts`:
     - Test `katlux_get_type` with multiple array items and mixed valid/invalid names.
     - Test `katlux_batch` with multi-tool heterogeneous payloads (e.g. `get_type` + `lookup_prop` + `scaffold_component`).
     - Test partial failure handling within a batch.
5. **Build & Validate**:
   - Run `npm test -w packages/katlux-mcp` (Vitest).
   - Run `npm run build -w packages/katlux-mcp`.

---

## 4. Acceptance Criteria

- [x] `katlux_get_type` accepts `name: string | string[]` and returns clean batch responses.
- [x] `katlux_batch` registered and functional across all read and scaffold tools.
- [x] Safe error isolation: individual sub-tool errors in a batch do not abort remaining calls.
- [x] 100% backward compatibility maintained for existing single-call usages.
- [x] Zero `any` types in implementation.
- [x] Unit tests pass with 100% success rate.
