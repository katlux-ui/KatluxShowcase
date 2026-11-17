# [TASK-074] Katlux MCP: Vue `<script setup>` Reactive Ranges (`computed`/`watch`), Nuxt Auto-Import & `provide`/`inject` Graph, and i18n Key Indexing

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium / AI Context Efficiency & Token Reduction)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp-core` & `@katlux/mcp-helper` (`packages/katlux-mcp-core/src/introspection/analyzers/typeAnalyzer.ts`, `componentAnalyzer.ts`, `sfcSections.ts`, `vueCompositionAnalyzer.ts`, `i18nAnalyzer.ts`, `packages/katlux-mcp-core/src/introspection/scanner/fileClassifier.ts`, `factExtractor.ts`, `packages/katlux-mcp-core/src/introspection/graph.ts`, `cache.ts`, `packages/katlux-mcp-core/src/tools/inspectProject/sliceCollector.ts`, `sliceRenderer.ts`, `typesAndDatabase.ts`, `packages/katlux-mcp-helper/src/analyzers/katluxEnricher.ts`, `packages/katlux-mcp-helper/src/tools/validateCode.ts`)
- **Related Tasks**: `[TASK-061]`, `[TASK-071]`, `[DEBT-044]`
- **Assignee**: Unassigned

---

## 1. Objective

Eliminate the remaining full-file `read_file` calls in Vue 3 / Nuxt 3 + Katlux projects by indexing:
1. **Vue SFC Block Boundaries & `<script setup>` Reactive Declarations (`[Lstart-Lend]`)**:
   - Index `<template>`, `<script setup>`, and `<style>` line ranges on every `.vue` file.
   - Index `computed(() => { ... })`, `watch(..., () => { ... })`, `watchEffect(() => { ... })`, and arrow-function handlers (`const syncCode = () => { ... }`) in `<script setup>` and `.ts` files with exact `[lineStart-lineEnd]` ranges so AI agents never have to read a 250-line `<script setup>` block just to locate one `computed` or `watch`.
2. **Nuxt Auto-Import (`use*`) & Vue `provide`/`inject` Dependency Graph Edges**:
   - Under Nuxt's Zero-Import standard, components call `useVirtualDataset()`, `useKatluxI18n()`, `useOrders()`, or Pinia `use*Store()` without `import` statements. Index these calls and wire `uses` ↔ `usedBy` edges in `ProjectGraph`.
   - Index `provide(key, ...)` and `inject(key, ...)` across components/composables to wire parent↔descendant dependency edges (`provides#<key>`) that static `import` statements cannot see.
3. **i18n Translation Keys (`t('...')` ↔ Locale Dictionaries)**:
   - Index locale dictionary keys (`.json` / `.ts` locale files) with `[lineStart-lineEnd]` and match `t('...')` / `$t('...')` call sites across `.vue` and `.ts` files.
   - Surface missing translation keys (used in `t('...')` but missing in one or more locale files) in `katlux_validate_code` and `katlux_inspect_project`.

---

## 2. Deliverables & Architecture

### 2.1 SFC Block Ranges & Reactive Declaration Indexing (`typeAnalyzer.ts` & `componentAnalyzer.ts`)
1. **SFC Section Ranges**:
   - Record `templateRange: [lineStart, lineEnd]`, `scriptRange: [lineStart, lineEnd]`, and `styleRanges: Array<[lineStart, lineEnd]>` on `IFileFacts` for `.vue` files and display a compact header line in `scope: 'slice'` (e.g. `sections: <template L1-L11> <script setup L13-L188> <style L190-L282>`).
2. **Reactive & Local Arrow Declarations (`typeAnalyzer.ts`)**:
   - Extend symbol extraction to capture top-level `<script setup>` and module declarations:
     - `const <name> = computed<...>(() => ...)` → `kind: 'computed'`, `[Lstart-Lend]`
     - `watch(<source>, (...) => { ... })` / `watchEffect((...) => { ... })` → `kind: 'watch'`, `[Lstart-Lend]` (including watched source identifier in signature)
     - Non-exported `const <name> = (...) => { ... }` inside `<script setup>` → `kind: 'function'`, `[Lstart-Lend]`

### 2.2 Nuxt Auto-Import (`use*`) & `provide`/`inject` Graph (`scanner.ts` & `graph.ts`)
1. **Auto-Imported Composables & Stores**:
   - Extract `use[A-Z][a-zA-Z0-9_]*\s*(?:<[^>]*>)?\s*\(` call sites in `<script>` and `.ts` files.
   - In `buildProjectGraph`, resolve un-imported `use*` calls against workspace `composables/**` exports, `stores/**` exports, and known `@katlux/*` composables (`useKatluxI18n`, `useKatluxValidation`, `useVirtualDataset`, `useDataProvider`), adding `uses` ↔ `usedBy` edges (`confidence: 'inferred'`).
2. **`provide` / `inject` Edges**:
   - Extract `provide(KEY, ...)` and `inject(KEY, ...)` (both string literal keys and imported `InjectionKey` symbols) in `.vue` and `.ts` files.
   - Create graph hub nodes `provide#<key>` linking provider files (`provides`) to consumer files (`injects`).

### 2.3 i18n Key Indexing & Missing-Key Validation (`i18nAnalyzer.ts`)
1. **Locale File Scanner**:
   - Allow `isInspectableSourceFile` to inspect locale files under `locales/**/*.{json,ts,js}`, `i18n/**/*.{json,ts,js}`, or `**/en.{json,ts}` (skipping `package.json`, `tsconfig.json`, and lockfiles).
   - Flatten nested locale keys (e.g. `datatable.bulkActions.selected`) with 1-based `[lineStart-lineEnd]` per locale (`en`, `tr`, etc.).
2. **Call-Site Matching & Validation**:
   - Extract static `t('key')` and `$t('key')` usages in templates and scripts.
   - In `katlux_validate_code` and `scope: 'slice'`, warn when a static `t('key')` call is missing from the project's locale dictionaries or missing from a secondary locale.

---

## 3. Acceptance Criteria

- [x] **Positive (Reactive Ranges)**: Inspecting `CodeBlock.vue` in `scope: 'slice'` lists `computed highlighted [L115-L139]`, `computed displayLang [L170-L181]`, `fn syncCode [L159-L165]`, and SFC section boundaries (`<template>`, `<script setup>`, `<style>`).
- [x] **Positive (Auto-Imports & `provide`/`inject`)**: A `.vue` component calling an auto-imported workspace composable `useOrders()` (without an `import` statement) or `inject(TABS_KEY)` is linked in `ProjectGraph` (`uses` / `usedBy`) and appears in `scope: 'slice'`.
- [x] **Negative (No False-Positive Auto-Imports)**: Standard JS/Vue primitives or local variables that do not match a workspace composable or known Katlux composable do not create dangling graph nodes.
- [x] **Positive & Negative (i18n Keys)**: Valid `t('...')` keys resolve to their locale file `[Lstart-Lend]`; a missing key in a `.vue` file triggers a diagnostic warning in `katlux_validate_code`, while dynamic template keys (`t(\`status.\${code}\`)`) are marked `dynamic` without false-positive errors.
- [x] **Cache Invalidation**: Modifying a locale file or composable triggers warm delta reparse and updates the Layer 2 graph and i18n key map on next sync.
- [x] `npm run ai:test` and `npm run ai:check` pass across all monorepo targets.

---

## 4. Verification
- `npm run ai:test -- packages/katlux-mcp/tests/inspectProject.spec.ts`
- `npm run ai:check`

