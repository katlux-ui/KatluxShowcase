# [TASK-058] Katlux MCP Tool Consolidation, Schema Deduplication & Lossless Compact Output

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High / MCP Token & Context Efficiency)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp` (`packages/katlux-mcp/src/index.ts`, `src/tools/*`)
- **Related Tasks**: `[TASK-056]`, `[TASK-057]`
- **Assignee**: Unassigned

---

## 1. Objective & Core Rule

Reduce the token footprint of `@katlux/mcp` itself (both in `ListToolsRequestSchema` tool registration and in `katlux_query` responses) **without losing any semantic clarity**.

> [!IMPORTANT]
> **Non-Negotiable Rule — Do NOT Shorten or Weaken Descriptions:**
> Every tool description, parameter description, component prop description, and provider instruction must remain **100% explicit and detailed** so the AI understands how to use Katlux without guessing or hallucinating. Token savings must come strictly from **removing structural duplication, consolidating redundant tools, and eliminating repetitive JSON punctuation (`JSON.stringify(..., null, 2)`)** — never from vague or abbreviated descriptions.

---

## 2. Deliverables

### 2.1 Remove Schema Duplications in [`src/index.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/index.ts)
- In `katlux_scaffold` ([`src/index.ts` L152-L181](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/index.ts#L152-L181)), `template` and `pattern` currently duplicate the exact same 9-item `enum` array in the JSON Schema. Keep `template` in the public schema while still accepting `pattern` as an internal fallback in `CallToolRequestSchema`.

### 2.2 Consolidate the 5 Scaffolding Tools into Unified `katlux_scaffold`
Earlier, we consolidated 7 lookup tools (`get_component`, `lookup_prop`, `get_provider`, `get_tokens`, `list_icons`, `get_type`) into `katlux_query`. However, `ListToolsRequestSchema` still exposes **5 separate scaffolding tools**:
1. `katlux_scaffold_component`
2. `katlux_scaffold_provider`
3. `katlux_scaffold` (pages/blocks)
4. `katlux_create_preset`
5. `katlux_scaffold_preset_component`

**Consolidation Plan:**
- Unify all scaffolding operations under **`katlux_scaffold`** in `ListToolsRequestSchema` with an explicit `kind` / `target` discriminator (`'component' | 'provider' | 'page' | 'preset' | 'preset-component'`) and explicit, detailed parameter descriptions.
- Keep all 5 legacy tool names registered in `CallToolRequestSchema` and `katlux_batch` so existing scripts, prompts, and unit tests continue to work with 100% backward compatibility.
- **Resulting Public MCP Tool Surface (5 Tools Total):**
  1. `katlux_inspect_project` *(Workspace & cross-stack project introspection — TASK-057)*
  2. `katlux_query` *(Katlux components, props, providers, tokens, icons, types, encryption)*
  3. `katlux_scaffold` *(Unified generator for components, providers, page blocks, presets, and preset component overrides)*
  4. `katlux_validate_code` *(Self-correction linter for raw `code` or `filePath`)*
  5. `katlux_batch` *(Single-turn multi-tool execution)*

### 2.3 Lossless Compact Format for `katlux_query` Outputs (Replacing Pretty-Printed `JSON.stringify(obj, null, 2)`)
Currently, [`getComponent.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/tools/getComponent.ts#L78), [`getProvider.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/tools/getProvider.ts#L38), [`getTokens.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/tools/getTokens.ts#L33), [`getType.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/tools/getType.ts#L93), and [`lookupProp.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/tools/lookupProp.ts#L73) return `JSON.stringify(data, null, 2)`.

#### Why This Is 100% Valid MCP Format & Better Understood by All AI Models:
1. **Native MCP `type: 'text'` Contract:**
   - The MCP specification (`@modelcontextprotocol/sdk`) wraps tool responses as `{ content: [{ type: 'text', text: '...' }] }`.
   - Even when we used `JSON.stringify(component, null, 2)`, MCP was still sending a `type: 'text'` string — which caused the inner JSON quotes to be **double-escaped** over the JSON-RPC wire (`"{\n  \"name\": \"pageSize\",\n  \"type\": \"number\"..."`), adding `\"` backslash noise that smaller/local models have to mentally unescape.
2. **Every Coding LLM Is Trained on TypeScript `.d.ts` Syntax:**
   - All models (Claude, Gemini, GPT, DeepSeek, Qwen, and local Ollama models) are heavily pre-trained on TypeScript `.d.ts` declaration files and JSDoc comments.
   - Formatting items as `name: type = default — description` matches the exact syntax the model writes in Vue/TypeScript code while eliminating ~35–40% of repetitive JSON punctuation (`{`, `}`, `"name":`, `"type":`, `"default":`, `"description":`).
3. **Zero Information Lost + Optional `format: 'json'` Preserved:**
   - **100% of every description, TypeScript type, and default value is preserved verbatim.**
   - Add an optional `format?: 'text' | 'json'` parameter (default `'text'`) to `katlux_query` so programmatic callers or tests that explicitly request `'json'` still receive raw JSON.

#### Side-by-Side Comparison (2 Props of `KDatatable`):

**Before (`JSON.stringify(component, null, 2)` — ~68 tokens):**
```json
{
  "props": [
    {
      "name": "dataProvider",
      "type": "ADataProvider<T>",
      "default": "undefined",
      "description": "Data provider instance managing rows, pagination, and filtering"
    },
    {
      "name": "pageSize",
      "type": "number",
      "default": "10",
      "description": "Number of rows displayed per page"
    }
  ]
}
```

**After (Lossless Compact TypeScript-Style Format — ~36 tokens, 0% information lost):**
```text
[component] KDatatable — Enterprise data table with sorting, filtering, pagination, and virtual scroll.
Props:
  dataProvider: ADataProvider<T> = undefined — Data provider instance managing rows, pagination, and filtering
  pageSize: number = 10 — Number of rows displayed per page
Slots:
  #cell-{key} ({ row, value }) — Custom cell renderer for a specific column key
Events:
  @row-clicked (row: T) — Emitted when a user clicks a data row
```

---

## 3. Acceptance Criteria

- [x] Duplicate `pattern` enum removed from `katlux_scaffold` public schema while remaining supported in `CallToolRequestSchema`.
- [x] All 5 scaffolding modes accessible through unified `katlux_scaffold`, with legacy tool names still passing all existing unit tests in `CallToolRequestSchema` and `katlux_batch`.
- [x] All tool and parameter descriptions remain 100% explicit and unambiguous.
- [x] `katlux_query` outputs lossless compact text by default (preserving 100% of descriptions, types, and defaults) with ≥ 30% fewer tokens than `JSON.stringify(..., null, 2)`.
- [x] `npm run ai:check` reports 0 errors; `npm run ai:test` passes.

