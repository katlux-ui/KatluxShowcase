# [TASK-057-06] Phase 3: ORM & NoSQL Schemas, Presets & Tokens, Katlux-Related Types (`scope: 'presets' | 'types'`)

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low / Coverage Extension)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp` (`src/introspection/analyzers/orm.ts`, `presets.ts`, `types.ts`, `src/tools/inspectProject.ts`)
- **Parent Task**: `TASK-057`
- **Related Tasks**: TASK-057-5
- **Assignee**: Unassigned

---

## 1. Objective

_No objective provided._

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. ORM & NoSQL Model Schemas (extends `scope: 'sql'`)

Many Nuxt/Vue projects define their database schemas in code (SQL ORMs or NoSQL ODM/document schemas) rather than `.sql` files. Extract tables, collections, and fields into the **same output format** as TASK-057-5, with the source labelled:
- **Drizzle**: `pgTable` / `mysqlTable` / `sqliteTable('name', { … })` column builders.
- **Prisma**: `schema.prisma` `model` blocks (fields, `@id`, `@relation`).
- **Kysely / TypeORM / Sequelize**: `interface Database { <table>: <TableType> }`, `@Entity('name')` / `define('name', { … })`.
- **Mongoose / MongoDB ODM (NoSQL)**: `new Schema({ … })` and `mongoose.model('Name', schema)` / `@Schema()` classes — extracting field names, types, `ref` relations, and collection names.

Default/seed values are never output (same security rules as TASK-057-5).

---

## 4. Presets, Stylings & Tokens (`scope: 'presets'`) — Bidirectional

- Active preset and inheritance chain from `nuxt.config` / `app.config` (supporting both local `presets/<name>/` and workspace `packages/katlux-preset-*/` in `KatluxShowcase`).
- Local preset component overrides: `presets/<name>/components/K*/K*.vue` (and `packages/katlux-preset-*/src/runtime/components/K*/K*.vue`) → list with `file:line`, and a cross-check against `preset-contracts.manifest.json` (TASK-056) to flag contract drift (missing/extra props or emits).
- **Bidirectional Page / Component ↔ Styling / Token / CSS Class Linking**:
  - Overridden or consumed `--k-*` CSS variables and custom CSS classes across preset `css-variables.scss`, global `.scss`/`.css` files, and Page/Component `<style>` blocks, validated against `tokens.manifest.json` (unknown `--k-*` tokens are flagged).
  - Querying a `--k-*` token or CSS class lists every Preset, `.scss`/`.css` file, Component, and Page that defines or uses it; querying a Page/Component lists all CSS classes, `<style>` blocks, and `--k-*` tokens affecting it.

---

## 5. Classes, Interfaces & Katlux-Related Types (`scope: 'types'`) — Bidirectional + Lazy `.d.ts` Lookup

- **Bidirectional Class / Interface / Type ↔ Page / Component / Provider / Route / DB Linking**:
  - Row types/interfaces/classes connected to Katlux usage: provider generics (`new CAPIFlatServerDataProvider<IOrderRow>()`), column definitions, `bulkActions` / `rowActions` row parameters, and service/repository classes used by API handlers.
  - Indexed in **both directions**: querying a Class or Interface (`IOrderRow`, `OrderService`) shows its definition (`file:Lstart-Lend`) **and** every Page, Component, Provider, API Route, and DB query that uses it; querying a Page/Component/Route shows all Classes and Types it depends on.
- **Lazy On-Demand `node_modules` `.d.ts` & `@deprecated` Resolution**:
  - When a bound type, class, or imported helper is imported from an external package in `node_modules` (e.g., `import type { Order } from '@prisma/client'` or `@company/shared-types`), call `resolveExternalTypeDeclaration` (TASK-057-1) on demand to read **only** that package's `.d.ts` entry file, extract the target type/class signature **plus any JSDoc `@deprecated` notices** on the symbol or its properties/methods, and cache it in RAM.
  - Also extract JSDoc `@deprecated` notices on the project's own classes, interfaces, fields, and functions, surfacing deprecation warnings both on the declaration and on every Page/Component/Route that imports and uses the deprecated symbol.
- **Same-name class/interface collision handling**: Classes and interfaces are indexed by `${relPath}#${symbolName}` and linked via explicit file `import` edges (TASK-057-1). If two classes share the same name (e.g. `models/Order.ts#Order` and `dtos/Order.ts#Order`), explicit imports resolve to the exact file (`resolved`), and `target: 'Order'` lists both with their respective `file:line` coordinates.
- Output: signatures and fields only (no method bodies), with `file:line`.

`scope: 'slice'` is extended to include the types, classes, stylings, and ORM/NoSQL schema layers in both directions, completing the full bidirectional graph:
**Page ↔ Custom Component ↔ Katlux Component (+ Styling/Classes/Tokens) ↔ Provider/Composable ↔ API Route ↔ Service/Class ↔ SQL/ORM/NoSQL Database Object ↔ Types**.

---

## 6. Acceptance Criteria

- [x] Fixture tests for Drizzle, Prisma, Kysely, and Mongoose (NoSQL) schema samples producing the shared table/collection format.
- [x] Preset scope lists overrides (including `KatluxShowcase` workspace presets), flags contract drift against `preset-contracts.manifest.json`, and flags unknown `--k-*` tokens.
- [x] Types scope returns only Katlux-connected types; unrelated project types are excluded unless matched via `target`.
- [x] Scenario S5 (preset question) answered from a single `scope: 'presets'` call; `tokenEfficiency.spec.ts` passes across all phases.
- [x] `npm run ai:check` 0 errors; `npm run ai:test` passes.
