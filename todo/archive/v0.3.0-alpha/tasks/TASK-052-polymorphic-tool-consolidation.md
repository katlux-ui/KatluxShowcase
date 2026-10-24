# [TASK-052] @katlux/mcp: Polymorphic Tool Consolidation (`katlux_query`) to Stop Passive System-Prompt Drain

- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/mcp`
- **Assignee**: Unassigned

---

## 1. Description

Eliminate passive system-prompt token bloat by consolidating fragmented read-only MCP lookup tools into a single, high-performance polymorphic query tool: **`katlux_query`**.

### The Passive System-Prompt Drain Problem
In MCP client integrations (such as Claude Desktop, Cursor, Cline, Windsurf, and VS Code extensions), every registered tool injects its full JSON schema, parameter list, and descriptive text directly into the LLM system prompt on **every single turn**—even when zero tools are called:
- Registering 8–10 separate read tools (`katlux_get_component`, `katlux_lookup_prop`, `katlux_list_components`, `katlux_get_provider`, `katlux_list_icons`, `katlux_get_tokens`, `katlux_get_encryption`, `katlux_get_type`) consumes **1,800 to 2,800 passive tokens** on every message.
- Over a standard 20-message AI pairing session, this burns **~40,000–55,000 input tokens** purely on unused tool definitions.

### The Solution
Collapse all read-only inspection operations into **`katlux_query`**:
- Replaces 8 individual JSON schemas with **1 clear, expressive schema**.
- **Preserves rich, clear, and comprehensive descriptions** so AI models fully understand capabilities, search syntax, and expected outputs without confusion.
- Maintains 100% backward compatibility via internal router delegation (existing tool names remain callable).

---

## 2. Tool Specification: `katlux_query`

### 2.1 Input Schema
```typescript
interface KatluxQueryArgs {
  /**
   * Domain-prefixed query string or keyword to look up.
   *
   * Supported query prefixes:
   * - 'type:<Name>'        -> Exact or fuzzy TypeScript interface, type alias, or enum (e.g. 'type:IDataFilter', 'type:ECacheStrategy', 'type:ITreeNode')
   * - 'component:<Name>'   -> Complete component API schema including props, slots, and events (e.g. 'component:KDatatable', 'component:KModal')
   * - 'prop:<Comp>.<Prop>' -> Ultra-compact atomic lookup for a specific component prop, slot, or event (e.g. 'prop:KDatatable.virtualScroll', 'prop:KCombobox.modelValue')
   * - 'provider:<Name>'    -> Provider constructor options, methods, and lifecycle recipes (e.g. 'provider:CAPIFlatServerDataProvider', 'provider:CWebCryptoEncryptionProvider')
   * - 'token:<Category>'   -> Design tokens and CSS custom properties (e.g. 'token:color', 'token:button', 'token:typography')
   * - 'icon:<Name>'        -> Built-in SVG icon lookup or icon list search (e.g. 'icon:arrow', 'icon:check', 'icon:all')
   * - 'crypto:<Topic>'     -> Cryptographic architecture, E2EE recipes, and security models (e.g. 'crypto:overview', 'crypto:symmetric', 'crypto:keyManagement')
   *
   * Plain queries without prefix (e.g. 'IDataFilter', 'KDatatable', 'ECacheStrategy') are automatically resolved by smart domain matching.
   */
  query: string

  /**
   * Optional filter or sub-section to narrow down results and minimize response tokens:
   * - For components: filters props, slots, or events matching a keyword (e.g. 'selection', 'virtual')
   * - For encryption: filters by 'reference', 'examples', or 'instructions'
   * - For types: filters by category ('providers', 'encryption', 'toolkit', 'charts')
   */
  filter?: string
}
```

### 2.2 Output Format Examples

#### Query: `type:IDataFilter`
```json
{
  "domain": "type",
  "result": {
    "name": "IDataFilter",
    "kind": "interface",
    "package": "@katlux/providers",
    "importStatement": "import type { IDataFilter } from '@katlux/providers'",
    "definition": "export interface IDataFilter {\n  field: string\n  operator: EDataFilterOperator\n  value: unknown\n}",
    "description": "Atomic filter condition applied to DataProviders",
    "relatedTypes": ["EDataFilterOperator", "IDataFilterGroup"]
  }
}
```

#### Query: `prop:KDatatable.virtualScroll`
```json
{
  "domain": "prop",
  "result": {
    "component": "KDatatable",
    "prop": "virtualScroll",
    "type": "boolean",
    "default": "false",
    "description": "Enables virtual scrolling viewport for massive datasets (10k+ rows)"
  }
}
```

---

## 3. High-Level Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                          katlux_query Tool                             │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
              ┌────────────────────┼────────────────────┐
              ▼                    ▼                    ▼
     type:* / type name   component:* / K*      prop:Comp.prop
     handleGetType()      handleGetComponent()  handleLookupProp()
              │                    │                    │
              ▼                    ▼                    ▼
     provider:* / C*       token:* / CSS        icon:* / SVG
     handleGetProvider()   handleGetTokens()    handleListIcons()
                                   │
                                   ▼
                             crypto:* / E2EE
                             handleGetEncryption()
```

---

## 4. Implementation Steps

1. **Implement `katlux_query` Handler (`packages/katlux-mcp/src/tools/query.ts`)**:
   - Parse `query` string for prefixes (`type:`, `component:`, `prop:`, `provider:`, `token:`, `icon:`, `crypto:`).
   - If no prefix is present, use intelligent auto-routing:
     - `K[A-Z]...` -> route to `handleGetComponent`
     - `C[A-Z]...` / `A[A-Z]...` / `Request...` -> route to `handleGetProvider`
     - `I[A-Z]...` / `E[A-Z]...` / `T[A-Z]...` -> route to `handleGetType`
     - Otherwise search components and types by substring.
   - Dispatch to existing, battle-tested handler functions (`handleGetType`, `handleGetComponent`, `handleLookupProp`, etc.).
2. **Register in `packages/katlux-mcp/src/index.ts`**:
   - Register `katlux_query` as the primary unified inspection tool.
   - Retain existing individual tool handlers in the `CallToolRequestSchema` switch statement for 100% backward compatibility.
3. **Static Prefix & Prompt Caching Optimization**:
   - Ensure tool registration order in `ListToolsRequestSchema` is strictly deterministic.
   - Descriptions remain thorough, detailed, and informative while schema definitions stay unified.
4. **Unit Test Suite (`packages/katlux-mcp/tests/tools.spec.ts`)**:
   - Test prefixed queries (`type:IDataFilter`, `component:KDatatable`, `prop:KDatatable.virtualScroll`, `provider:CFlatClientDataProvider`, `token:color`, `icon:arrow`).
   - Test auto-detected queries without prefix (`IDataFilter`, `KButton`, `CAPIFlatServerDataProvider`).
   - Test error handling when query doesn't match any known domain.

---

## 5. Acceptance Criteria

- [x] `katlux_query` implemented supporting all 7 inspection domains (`type`, `component`, `prop`, `provider`, `token`, `icon`, `crypto`).
- [x] Rich, detailed descriptions maintained so AI pairs have clear instructions and usage examples.
- [x] Smart auto-routing resolves unprefixed queries (`IDataFilter`, `KDatatable`, `CWebCryptoEncryptionProvider`).
- [x] Existing individual tool names continue to function without breaking legacy callers.
- [x] Tool registration order remains deterministic for static prompt prefix caching.
- [x] Vitest unit tests pass with 100% success rate.
