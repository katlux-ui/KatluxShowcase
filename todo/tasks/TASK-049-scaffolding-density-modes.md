# [TASK-049] @katlux/mcp: Scaffolding Density Modes (`minimal` vs `full`) for Maximum Token Pruning

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/mcp`
- **Assignee**: Unassigned

---

## 1. Description

Introduce a **density mode parameter** (`density: 'minimal' | 'full'`) across `@katlux/mcp` scaffolding tools (`katlux_scaffold_component`, `katlux_scaffold_provider`, and `katlux_scaffold`).

### Default Value Decision: `minimal` (Recommended)
- **Why `minimal` as default?**
  AI pairs and automated coding agents invoke scaffolding tools repeatedly to insert working code into existing files. Generating verbose placeholder functions (`function handleCreate() {}`, `function handleEdit() {}`), redundant default props (`:virtualScroll="false"`, `:closeOnOutsideClick="true"`), and unneeded dictionaries (`columnHeaders` when fields match headers) wastes 60–75% of generation tokens per call.
- By defaulting to `minimal`, AI agents receive only the essential, compile-safe core code (~25–40 tokens).
- Human engineers or agents requesting a comprehensive starter kit can explicitly specify `density: 'full'` (~100–180 tokens).

---

## 2. Specification & API Design

### 2.1 Input Schema Additions

Update `katlux_scaffold_component`, `katlux_scaffold_provider`, and `katlux_scaffold`:

```typescript
export type ScaffoldDensity = 'minimal' | 'full'

// Added to IScaffoldComponentOptions, IScaffoldProviderOptions, and IScaffoldOptions:
interface ScaffoldingCommonOptions {
  /**
   * Scaffolding density mode:
   * - 'minimal' (default): Generates strictly required props and imports without empty stubs, redundant defaults, or optional dictionaries (~25–40 tokens).
   * - 'full': Generates complete starter boilerplate including column headers, row actions, dialog footers, and handler stubs (~100–180 tokens).
   */
  density?: 'minimal' | 'full'
}
```

---

## 3. Density Comparison by Tool

### 3.1 Component Scaffolding (`katlux_scaffold_component`)

#### Example: `KDatatable`
* **`density: 'minimal'` (Default — ~25 tokens)**:
  ```pug
  <template lang="pug">
  KDatatable(
    :dataProvider="dataProvider"
    :visibleFields="['id', 'name', 'status']"
  )
  </template>

  <script setup lang="ts">
  import { CAPIFlatServerDataProvider } from '@katlux/providers'

  const dataProvider = new CAPIFlatServerDataProvider({
    url: '/api/items'
  })
  </script>
  ```

* **`density: 'full'` (~110 tokens)**:
  Includes `columnHeaders` map, `rowActions` definitions with edit/delete buttons, and action handler function stubs (`handleEdit`, `handleDelete`).

---

#### Example: `KModal`
* **`density: 'minimal'` (Default — ~20 tokens)**:
  ```pug
  <template lang="pug">
  KModal(modalId="item-modal" :opened="isModalOpen" :closeModal="closeModal")
    p Modal body content
  </template>

  <script setup lang="ts">
  import { ref } from 'vue'

  const isModalOpen = ref(false)
  const closeModal = () => { isModalOpen.value = false }
  </script>
  ```

* **`density: 'full'` (~95 tokens)**:
  Includes `#header` slot with title, `#content` slot, `#footer` slot with Cancel/Confirm `KButton` grid, and `handleConfirm` stub.

---

### 3.2 Provider Scaffolding (`katlux_scaffold_provider`)

#### Example: `CAPIFlatServerDataProvider`
* **`density: 'minimal'` (Default — ~20 tokens)**:
  ```typescript
  import { CAPIFlatServerDataProvider } from '@katlux/providers'

  export const invoiceDataProvider = new CAPIFlatServerDataProvider({
    url: '/api/invoices'
  })
  ```

* **`density: 'full'` (~90 tokens)**:
  Includes typed row interfaces (`IInvoiceRecord`), explicit `pageSize`, cache strategy configuration, error listeners, and exported helper functions.

---

## 4. Implementation Steps

1. **Update Tool Schemas (`packages/katlux-mcp/src/types/tools.ts`)**:
   - Add `density?: 'minimal' | 'full'` to:
     - `IScaffoldComponentOptions`
     - `IScaffoldProviderOptions`
     - `IScaffoldOptions`
2. **Update Zod Validation Schemas**:
   - In `packages/katlux-mcp/src/tools/scaffold/components.ts`:
     - Add `density: z.enum(['minimal', 'full']).optional().default('minimal')`.
   - In `packages/katlux-mcp/src/tools/scaffold/providers.ts`:
     - Add `density: z.enum(['minimal', 'full']).optional().default('minimal')`.
   - In `packages/katlux-mcp/src/tools/scaffold/index.ts`:
     - Add `density: z.enum(['minimal', 'full']).optional().default('minimal')`.
3. **Refactor Snippet Builders**:
   - Adjust `snippetBuilders` in `components.ts`, `providers.ts`, and `patterns.ts` to branch on `density`.
   - In `minimal` mode:
     - Strip redundant defaults (`virtualScroll="false"`, `closeOnOutsideClick="true"`).
     - Omit `columnHeaders` when keys match labels.
     - Omit empty no-op handler stubs (`function handleCreate() {}`).
4. **Unit Testing (`packages/katlux-mcp/tests/tools.spec.ts`)**:
   - Verify `density: 'minimal'` emits compact code with zero placeholder stubs.
   - Verify `density: 'full'` emits complete starter boilerplate.
   - Verify omitting `density` defaults to `minimal`.

---

## 5. Acceptance Criteria

- [ ] `density: 'minimal' | 'full'` accepted across `katlux_scaffold_component`, `katlux_scaffold_provider`, and `katlux_scaffold`.
- [ ] Default density is `'minimal'`.
- [ ] `minimal` mode cuts emitted tokens by 50–70% by omitting redundant defaults, empty stubs, and optional maps.
- [ ] `full` mode remains available for complete boilerplate generation.
- [ ] All generated code maintains zero `any` and zero inline styles.
- [ ] 100% backward compatible for existing callers.
- [ ] Vitest test suite passes with 100% success rate.
