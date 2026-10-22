# [TASK-046] @katlux/mcp: Decomposed & Modular Scaffolding Engine (Atomic Components, Providers & Composite Snippets)

- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/mcp`
- **Assignee**: Antigravity Agent

---

## 1. Description

Expand and decompose the scaffolding capabilities of `@katlux/mcp`.

Currently, `katlux_scaffold` is restricted to 4 rigid, full-page monolithic templates (`datatable-page`, `form-with-validation`, `tree-explorer`, `chart-dashboard`). In practical AI development, agents rarely need an entire monolithic page file; they frequently need:
1. **Atomic Component Snippets**: Idiomatic Pug template + `<script setup>` for any single Katlux component with correct props, slots, and events (e.g., `KCombobox` with remote search, `KDatePicker` range picker, `KModal` with dialog footer, `KGantt` timeline).
2. **Atomic Provider Recipes**: Provider instantiation boilerplate with proper options, caching, error handling, or encryption (e.g., `CAPIFlatServerDataProvider` with URL and cache strategy, `CFlatClientDataProvider` with chunked ingest, `CKeyManager` key derivation).
3. **Composite Snippets & Common Patterns**: Standard UI/UX blocks such as:
   - An **empty page** (`KPanel` with header action, breadcrumbs, and responsive grid).
   - A **datatable with top filter bar** (`KTextbox` search, `KCombobox` category, and `KDatePicker` range bound to `dataProvider.filterList`).
   - A **datatable with bulk actions** (`KBulkActions` integration).
   - A **modal CRUD form** with `useKatluxForm` and Zod validation.
   - A **master-detail / expandable row** data layout.

To keep token usage minimal and avoid returning hundreds of lines of boilerplate when only a small fragment is needed, the scaffolding tool will be **decomposed into atomic parts** while maintaining backward compatibility for full-page scaffolding.

---

## 2. Architectural Design & Tool Decomposition

Instead of overloading a single tool with dozens of conflicting parameters, the scaffolding system is structured into **atomic, single-responsibility MCP tools**:

```
MCP Scaffolding Suite
├── katlux_scaffold_component  -> Atomic component snippet (Pug/HTML + script setup)
├── katlux_scaffold_provider   -> Atomic data/encryption provider setup
└── katlux_scaffold (or _pattern) -> Composite architectural patterns & page layouts
```

### Tool 1: `katlux_scaffold_component` (Atomic Component Snippet)
Generates ready-to-use component template and script logic for **any** Katlux component (~80–150 tokens).

* **Input Schema**:
  ```typescript
  interface KatluxScaffoldComponentArgs {
    /** Component name, e.g. 'KDatatable', 'KCombobox', 'KModal', 'KGantt', 'KDatePicker', 'KTabs' */
    component: string

    /** Optional pattern variant, e.g. 'default', 'virtual', 'remote-search', 'range-mode', 'custom-cells' */
    variant?: string

    /** Template syntax: 'pug' (default) or 'html' */
    format?: 'pug' | 'html'
  }
  ```
* **Output**:
  Returns the exact template snippet, import statements, reactive state refs, and event handler stubs with 100% strict TypeScript types (zero `any`).

### Tool 2: `katlux_scaffold_provider` (Atomic Provider Setup)
Generates isolated data or cipher provider instantiation code (~60–120 tokens).

* **Input Schema**:
  ```typescript
  interface KatluxScaffoldProviderArgs {
    /** Provider class, e.g. 'CAPIFlatServerDataProvider', 'CFlatClientDataProvider', 'RequestProvider', 'CWebCryptoEncryptionProvider' */
    provider: string

    /** Entity name for route/model conventions, e.g. 'Invoice', 'Customer', 'Product' */
    entityName?: string

    /** Enabled feature presets */
    features?: Array<'caching' | 'encryption' | 'chunked' | 'pagination' | 'tag-invalidation'>
  }
  ```
* **Output**:
  Returns the typed import statement, constructor options, lifecycle hooks (e.g. `onMounted` / SSR hydration), and reactive data bindings.

### Tool 3: `katlux_scaffold` / `katlux_scaffold_pattern` (Composite Patterns & Pages)
Generates multi-component architectural blocks and pages.

* **Supported Patterns**:
  1. `empty-page`: Minimal standard page with `KPanel`, breadcrumb/header actions, and responsive layout.
  2. `datatable-with-filters`: `KPanel` + top filter toolbar (`KTextbox`, `KCombobox`, `KDatePicker`) bound to `dataProvider.filterList` + `KDatatable`.
  3. `datatable-bulk-actions`: `KDatatable` paired with `KBulkActions` toolbar.
  4. `modal-crud-form`: `KModal` containing a form powered by `useKatluxForm` and Zod validation schema.
  5. `tree-master-detail`: `KTreeView` on the left pane with a details `KPanel` on the right.
  6. `chart-dashboard`: Multi-chart dashboard with summary KPI cards.
  7. `legacy-pages`: Backward-compatible aliases for `datatable-page`, `form-with-validation`, `tree-explorer`.

* **Input Schema**:
  ```typescript
  interface KatluxScaffoldPatternArgs {
    /** Pattern or page type */
    pattern: 
      | 'empty-page'
      | 'datatable-with-filters'
      | 'datatable-bulk-actions'
      | 'modal-crud-form'
      | 'tree-master-detail'
      | 'chart-dashboard'

    /** Singular entity name, e.g. 'Invoice', 'User', 'Product' */
    entityName: string

    /** Provider type for data-backed patterns */
    useServerProvider?: boolean

    /** Template syntax: 'pug' (default) or 'html' */
    format?: 'pug' | 'html'
  }
  ```

---

## 3. Engineering & Standards Compliance

All code emitted by the scaffolding suite must adhere strictly to repository rules:
1. **Zero `any` Types**: Generated scripts must use concrete interfaces, generics (`TRow`), and proper event signatures.
2. **Zero Inline Styles**: No `style="..."` attributes; styling must use CSS custom properties (`var(--primary-*)`) and scoped SCSS.
3. **Pug First**: Default template syntax is idiomatic Pug, with optional clean Vue HTML template output when requested.
4. **Token-Efficiency**: Output is focused and concise; comments are informative without unnecessary verbosity.

---

## 4. Implementation Steps

1. **Modular Engine Directory (`packages/katlux-mcp/src/tools/scaffold/`)**:
   - Refactor monolithic `scaffold.ts` into a modular package:
     - `components.ts`: Component snippet generator with variants.
     - `providers.ts`: Provider recipe generator with feature flags.
     - `patterns/`: Pattern templates (`empty-page.ts`, `datatable-filters.ts`, `modal-form.ts`, etc.).
     - `index.ts`: Shared entry point and legacy compatibility router.
2. **Register New MCP Tools**:
   - In `packages/katlux-mcp/src/index.ts`:
     - Register `katlux_scaffold_component`.
     - Register `katlux_scaffold_provider`.
     - Upgrade `katlux_scaffold` to support the new composite patterns while keeping legacy arguments working.
3. **Update IDE Schemas**:
   - Create tool definition JSON files in `/home/cagatay/.gemini/antigravity-ide/mcp/katlux/`:
     - `katlux_scaffold_component.json`
     - `katlux_scaffold_provider.json`
     - Updated `katlux_scaffold.json`
4. **Unit Test Suite**:
   - In `packages/katlux-mcp/tests/scaffold.spec.ts`:
     - Test component scaffolding for individual components (`KDatatable`, `KModal`, `KCombobox`).
     - Test provider scaffolding with various feature flags (`caching`, `encryption`).
     - Test composite pattern generation (`empty-page`, `datatable-with-filters`, `modal-crud-form`).
     - Verify generated snippets contain zero `any` and zero inline styles.

---

## 5. Acceptance Criteria

- [x] `katlux_scaffold_component` implemented for all core Katlux components with Pug and HTML formats.
- [x] `katlux_scaffold_provider` implemented supporting `CAPIFlatServerDataProvider`, `CFlatClientDataProvider`, `RequestProvider`, and cipher providers.
- [x] `katlux_scaffold` enhanced with composite patterns: `empty-page`, `datatable-with-filters`, `datatable-bulk-actions`, and `modal-crud-form`.
- [x] Legacy template names (`datatable-page`, `form-with-validation`, etc.) remain fully backwards compatible.
- [x] All generated code conforms to repository rules: zero `any` and zero inline styles.
- [x] Unit tests covering all tools and patterns pass with 100% success rate.

---

## 6. Verification

- **Test Suite**:
  ```bash
  npm test -w packages/katlux-mcp
  ```
- **Linter / Quality Check**:
  ```bash
  npm run lint -w packages/katlux-mcp
  ```
