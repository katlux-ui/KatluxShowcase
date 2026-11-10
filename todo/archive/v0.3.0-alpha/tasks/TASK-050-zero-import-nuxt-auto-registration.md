# [TASK-050] Zero-Import Nuxt Auto-Registration for Providers & Enums (`@katlux/providers`)

- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/providers`, `@katlux/mcp`
- **Assignee**: Unassigned

---

## 1. Description

Eliminate top-of-file import boilerplate across Vue SFC files, reduce AI generation tokens by 60–120 tokens per file, and permanently prevent import path hallucinations by extending `@katlux/toolkit`'s Nuxt module with comprehensive auto-imports for `@katlux/providers`.

### The Problem
Currently, while `K*` components and toolkit composables are automatically imported via `addComponentsDir` and `addImportsDir`, classes and enums from `@katlux/providers` are **not** auto-imported. Developers and AI coding agents are forced to write repetitive imports at the top of every single `<script setup>`:
```typescript
// ❌ 60-120 output tokens wasted on every single SFC turn:
import { CTreeClientDataProvider, CAPITreeClientDataProvider, ECacheStrategy, EDataFilterOperator } from '@katlux/providers'
import type { IKDatatableAction, IDataFilter } from '@katlux/providers'
```
Furthermore, AI models frequently hallucinate incorrect package or alias paths (e.g. importing from `#providers`, `@katlux/toolkit`, or broken relative paths like `../../services/index`), triggering full compiler error/retry loops.

---

## 2. Technical Architecture

### 2.1 Provider & Enum Auto-Registration in Nuxt Module
In `packages/katlux-toolkit/src/module.ts`, register all common runtime exports from `@katlux/providers` via Nuxt Kit's `addImports`:

```typescript
// 1. Data Providers
const providerClasses = [
  'CFlatClientDataProvider',
  'CFlatServerDataProvider',
  'CAPIFlatClientDataProvider',
  'CAPIFlatServerDataProvider',
  'CTreeClientDataProvider',
  'CTreeServerDataProvider',
  'CAPITreeClientDataProvider',
  'CAPITreeServerDataProvider',
  'ADataProvider',
  'AAPIDataProvider'
]

// 2. Encryption Providers & Security Helpers
const encryptionClasses = [
  'CWebCryptoEncryptionProvider',
  'CWebCryptoAESCBCProvider',
  'CECDHEncryptionProvider',
  'CRSAEncryptionProvider',
  'CNodeCryptoEncryptionProvider',
  'CKeyManager',
  'CSearchIndex'
]

// 3. HTTP & Cache Providers
const requestAndCacheClasses = [
  'RequestProvider',
  'RequestQueue',
  'CApplicationCache',
  'CBrowserSessionCache',
  'CServerSessionCache',
  'CMemoryCache',
  'CLocalStorageCache',
  'CIndexedDBCache',
  'CCookieCache',
  'CacheProviderFactory'
]

// 4. Runtime Enums & Logic Helpers
const enumsAndHelpers = [
  'ECacheStrategy',
  'EDataFilterOperator',
  'EQueueStorage',
  'useFilterLogic',
  'useSortLogic',
  'useDebounce'
]

addImports(
  [...providerClasses, ...encryptionClasses, ...requestAndCacheClasses, ...enumsAndHelpers].map((name) => ({
    name,
    as: name,
    from: '@katlux/providers'
  }))
)
```

### 2.2 Global Type Declaration Generation
Ensure `.nuxt/imports.d.ts` exposes all common types globally or provide a global ambient declaration module (`@katlux/providers/global.d.ts`) so TypeScript recognizes common interfaces (`IKDatatableAction`, `IDataFilter`, `IDataSort`, `ITreeNode`) without manual `import type` statements.

### 2.3 Agent Rules & MCP Guidelines Synchronization
Update `.agents/rules/rules.md` and MCP system instructions with the explicit instruction:
> **Zero-Import Standard**:
> All `K*` components (`KDatatable`, `KModal`, etc.), `C*` provider classes (`CAPIFlatServerDataProvider`, `CFlatClientDataProvider`, etc.), and `E*` enums (`ECacheStrategy`, `EDataFilterOperator`) are globally auto-imported by the Nuxt module.
> **DO NOT generate top-level import statements for Katlux components, providers, or enums in Vue SFC files.**

---

## 3. Implementation Steps

1. **Update `packages/katlux-toolkit/src/module.ts`**:
   - Add `addImports` calls for all exported `@katlux/providers` runtime symbols.
   - Verify that Nuxt generates auto-import typings in `.nuxt/imports.d.ts`.
2. **Update MCP Scaffolding Tools**:
   - In `packages/katlux-mcp/src/tools/scaffold/components.ts` and `patterns.ts`:
     - Omit `import { ... } from '@katlux/providers'` from generated `<script setup>` snippets in Nuxt contexts or when `density: 'minimal'`.
3. **Update Agent Instructions**:
   - Update `.agents/rules/rules.md` to document the Zero-Import standard for AI pairs.
4. **Verification & Testing**:
   - Verify that pages in `apps/showcase` run and compile cleanly without manual imports.
   - Run Vitest suite to ensure no regressions across toolkit and MCP.

---

## 4. Acceptance Criteria
 
- [x] All `C*` data and cipher providers are auto-imported in Nuxt without manual import statements.
- [x] Runtime enums (`ECacheStrategy`, `EDataFilterOperator`) are auto-imported.
- [x] TypeScript compiler (`tsc`) resolves auto-imported symbols in Vue SFCs without error.
- [x] Agent rules documented to instruct AI agents against emitting unnecessary top-level imports.
- [x] Existing code with explicit imports remains 100% backward compatible (no duplicate identifier conflicts).
