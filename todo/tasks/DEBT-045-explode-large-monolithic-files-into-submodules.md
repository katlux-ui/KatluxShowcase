# DEBT-045: Explode Large Monolithic Files into Focused, Modular Submodules

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P2` (Maintainability, AI Context Efficiency & Single-Responsibility Modularity) |
| **Package** | `Monorepo (@katlux/mcp, @katlux/providers, @katlux/toolkit, apps/showcase, root, tests)` |
| **Subsystem** | Oversized Source Modules, Showcase Pages, Tooling Scripts & Test Suites |
| **Affected Files** | See baseline inventory in Section 1 (`36` source files `>= 600` lines; `10` `.vue` files `>= 600` lines; `13` test files `>= 700` lines) |
| **Target Milestone** | `v0.4.0-alpha` |

---

## 1. Problem Statement & Baseline File-Size Audit

Several core modules, showcase documentation pages, CLI/build scripts, and test suites have grown past `800–2,000+` lines. Monolithic files inflate AI context token usage during reads/edits, mix unrelated responsibilities, increase merge-conflict frequency, and make targeted unit testing harder.

A full audit of all **1,332 git-tracked files** (`git ls-files`) identified the largest candidates below, grouped by file type.

### 1.1 Tier 1 — Critical Runtime & Tooling Monoliths (`>= 1,000` lines, 11 files)

| Lines | Size | File |
| ---: | ---: | :--- |
| 2,052 | 62.4 KB | `packages/katlux-mcp/src/tools/inspectProject.ts` |
| 1,492 | 50.7 KB | `packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts` |
| 1,371 | 50.6 KB | `packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.ts` |
| 1,309 | 43.0 KB | `packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider.ts` |
| 1,256 | 37.7 KB | `packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts` |
| 1,153 | 43.2 KB | `publish.mjs` |
| 1,145 | 28.2 KB | `packages/katlux-mcp/src/tools/scaffold/patterns.ts` |
| 1,134 | 40.9 KB | `packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts` |
| 1,121 | 36.2 KB | `packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts` |
| 1,083 | 40.5 KB | `packages/katlux-providers/services/RequestProvider/RequestProvider.ts` |
| 1,044 | 42.9 KB | `packages/katlux-toolkit/bin/ai-tokens.mjs` |

### 1.2 Tier 2 — Large Runtime & Tooling Files (`800–999` lines, 9 files)

| Lines | Size | File |
| ---: | ---: | :--- |
| 999 | 29.8 KB | `packages/katlux-providers/services/EncryptionProvider/reencryptDataset.ts` |
| 970 | 28.0 KB | `packages/katlux-mcp/src/introspection/scanner.ts` |
| 964 | 33.0 KB | `packages/katlux-providers/services/RequestProvider/RequestQueue.ts` |
| 942 | 29.1 KB | `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts` |
| 932 | 38.3 KB | `packages/katlux-toolkit/src/runtime/composables/locales.ts` |
| 886 | 28.9 KB | `packages/katlux-providers/services/DataProvider/CAPITreeClientDataProvider.ts` |
| 873 | 41.8 KB | `packages/katlux-mcp/scripts/buildManifests.mjs` |
| 856 | 21.5 KB | `packages/katlux-mcp/src/tools/scaffold/components.ts` |
| 835 | 22.8 KB | `packages/katlux-mcp/src/introspection/analyzers/typeAnalyzer.ts` |

*(Additional `600–799` line source files to monitor: `CTreeServerDataProvider.ts` (798), `validateCode.ts` (770), `rewriteEncryptedFilters.ts` (706), `ADataProvider.ts` (693), `KCombobox.logic.ts` (692), `componentAnalyzer.ts` (691), `CWebCryptoAESCBCProvider.ts` (682), `CFlatServerDataProvider.ts` (676), `rangeBucketing.ts` (670), `CECDHEncryptionProvider.ts` (651), `CWebCryptoStreamCipher.ts` (643), `sql.ts` (630), `CRSAEncryptionProvider.ts` (624), `filterLogic.ts` (615), `create-preset.mjs` (606), `scaffold/index.ts` (603).)*

### 1.3 Tier 3 — Large Vue Pages & Components (`>= 600` lines, 10 files)

| Lines | Size | File |
| ---: | ---: | :--- |
| 1,468 | 46.7 KB | `apps/showcase/pages/directives/validation/index.vue` |
| 1,218 | 35.3 KB | `apps/showcase/pages/components/treeview.vue` |
| 1,205 | 38.9 KB | `apps/showcase/pages/components/datatable.vue` |
| 1,170 | 37.8 KB | `apps/showcase/pages/components/gantt.vue` |
| 945 | 28.6 KB | `apps/showcase/pages/components/composite-input.vue` |
| 687 | 33.5 KB | `apps/showcase/pages/providers/request/encryption.vue` |
| 685 | 18.4 KB | `packages/katlux-block-charts/src/runtime/components/KAreaChart/KAreaChart.vue` |
| 668 | 21.5 KB | `packages/katlux-block-charts/src/runtime/components/KBarChart/KBarChart.vue` |
| 642 | 17.0 KB | `packages/katlux-block-charts/src/runtime/components/KLineChart/KLineChart.vue` |
| 605 | 14.7 KB | `apps/showcase/layouts/default.vue` |

### 1.4 Tier 4 — Large Test & BDD Spec Files (`>= 700` lines, 13 files)

| Lines | Size | File |
| ---: | ---: | :--- |
| 1,762 | 62.8 KB | `packages/katlux-providers/services/EncryptionProvider/reencryptDataset.spec.ts` |
| 1,319 | 42.7 KB | `packages/katlux-mcp/tests/inspectProject.spec.ts` |
| 1,213 | 46.0 KB | `packages/katlux-mcp/tests/tools.spec.ts` |
| 1,210 | 59.4 KB | `tests/bdd/steps/components.steps.ts` |
| 1,007 | 31.6 KB | `tests/toolkit/KDatatable.virtual.test.ts` |
| 969 | 37.9 KB | `packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.spec.ts` |
| 908 | 36.1 KB | `packages/katlux-providers/services/EncryptionProvider/CWebCryptoEncryptionProvider.spec.ts` |
| 908 | 30.4 KB | `packages/katlux-providers/services/EncryptionProvider/key-pinning.spec.ts` |
| 888 | 27.7 KB | `packages/katlux-providers/services/RequestProvider/RequestQueue.encryption.spec.ts` |
| 867 | 36.2 KB | `packages/katlux-providers/services/EncryptionProvider/CKeyManager.spec.ts` |
| 853 | 25.7 KB | `packages/katlux-providers/services/EncryptionProvider/multi-kid-blind-index.spec.ts` |
| 828 | 28.2 KB | `tests/toolkit/useKatluxForm.integration.test.ts` |
| 703 | 25.9 KB | `tests/release/publish.test.ts` |

### 1.5 Excluded Generated / Lock / Build Artifacts

- `package-lock.json` (15,599 lines) — npm lockfile.
- `bundle-report.html` (4,950 lines / 807.7 KB) — tracked build report artifact (evaluate untracking/gitignoring separately).
- `packages/katlux-mcp/src/data/*.manifest.json` (`components.manifest.json`: 3,490 lines, `preset-contracts.manifest.json`: 2,945 lines, `providers.manifest.json`: 790 lines, `tokens.manifest.json`: 593 lines) and `packages/katlux-toolkit/bin/preset-contracts.json` (2,945 lines) — generated manifests.
- `apps/showcase/assets/data/navigation.json` (644 lines) — static navigation data.

---

## 2. Execution Plan & Architectural Guardrails

> **Scope & Token-Efficiency Strategy:** Splitting gives the highest AI token savings on multi-branch dispatchers, static registries/locales, showcase `.vue` pages, and large test specs. For stateful OOP classes (e.g., `*DataProvider`, `CSearchIndex`, `CNodeCryptoEncryptionProvider`), **do not** shatter `protected`/private instance state or prototype overrides across files (which increases multi-hop read/edit tokens and risks breaking inheritance/test spies) — extract **only pure, stateless helpers**.

### Architectural Guardrails (Mandatory)
1. **`@katlux/mcp` Dependency Graph (`export ... from` Re-Export Tracking):**
   - `scanner.ts` (`extractBasicFileFacts`) must treat `export { ... } from './sub'` and `export * from './sub'` as graph edges so facade barrels never sever `ProjectGraph` (`scope: "slice"`).
   - Avoid adding unnecessary intermediate barrel hops that would push routes/schemas past `MAX_SLICE_DEPTH = 4` in `inspectProject.ts`.
   - Preserve `provider` in filenames for provider modules so `isInspectableSourceFile` keeps `kind: 'provider'`.
2. **Nuxt Auto-Import Safety (`@katlux/toolkit`):**
   - `addImportsDir(resolve('./runtime/composables'))` auto-imports all top-level exports in `runtime/composables/*.ts`. Place composable submodules in **nested subdirectories** (e.g., `runtime/composables/locales/*.ts`, `runtime/composables/virtualDataset/*.ts`) so internal helpers do not pollute consumer app globals.
   - `addComponentsDir` registers all `.vue` files in `runtime/components` globally; do not place internal subcomponents inside `runtime/components/` unless intended as public `K*` components.
3. **OOP Inheritance & `protected` Method Contracts (`@katlux/providers`):**
   - Preserve public `C*`/`A*` class surfaces, `protected` override chains (`_assignAllData`, `_resetIndexTrackers`, `_countDefinedRows`, etc.), and class-prototype methods. Extract only pure stateless helpers.
4. **Related-Test Stem Naming (`collectRelatedTests`):**
   - When splitting `<stem>.spec.ts` or `<stem>.test.ts`, name split files `<stem>.<domain>.spec.ts` / `<stem>.<domain>.test.ts` (preserving the `<stem>.` prefix) so `inspectProject.ts` (`collectRelatedTests`) continues associating them with source files.

### Phased Execution

0. **Phase 0 — `@katlux/mcp` Scanner Re-Export Edge Support (`scanner.ts`):**
   - Update `extractBasicFileFacts` in `packages/katlux-mcp/src/introspection/scanner.ts` to index `export ... from '...'` statements as file/symbol edges in `imports` (with unit tests).
1. **Phase 1 — `@katlux/mcp` Tooling & Introspection (`inspectProject.ts`, `scaffold/patterns.ts`, `scaffold/components.ts`, `scanner.ts`, `buildManifests.mjs`, `typeAnalyzer.ts`):**
   - Split `inspectProject.ts` into focused scope handlers (`overview`, `stats`, `components`, `providers`, `presets`, `types`, `sql`, `slice`), shared formatting/truncation helpers, and git history utilities.
   - Split `scaffold/patterns.ts` and `scaffold/components.ts` into per-pattern/per-component template modules.
   - Split `scanner.ts` into file classification/walk, annotation/package-gate parsing, and fact extraction modules.
   - Split `buildManifests.mjs` and `typeAnalyzer.ts` into cohesive focused helpers.
2. **Phase 2 — `@katlux/providers` Pure Stateless Helper Extraction (`CSearchIndex.ts`, `CNodeCryptoEncryptionProvider.ts`, `AEncryptionProvider.ts`, `reencryptDataset.ts`, `*DataProvider.ts`, `RequestProvider.ts`, `RequestQueue.ts`):**
   - Extract **only** pure stateless helpers (e.g., trigram/token normalization, envelope serialization, filter/query rewriting, key derivation/validation utilities, queue storage/retry serialization) while keeping class methods, `protected` overrides, and instance state intact on the class prototype.
3. **Phase 3 — `@katlux/toolkit` & Release Scripts (`locales.ts`, `useVirtualDataset.ts`, `ai-tokens.mjs`, `publish.mjs`):**
   - Split `locales.ts` into per-locale dictionaries inside a nested `runtime/composables/locales/` directory re-exported from `locales.ts`.
   - Extract pure windowing/selection/tree-flattening helpers from `useVirtualDataset.ts` into `runtime/composables/virtualDataset/` (keeping `useVirtualDataset.ts` as the top-level composable).
   - Split `publish.mjs` and `ai-tokens.mjs` into modular CLI arg parsing, discovery, formatting, and runner modules.
4. **Phase 4 — Showcase Pages (`apps/showcase/pages/**`) & Block Charts (`K*Chart.vue`):**
   - Decompose >900-line showcase pages (`directives/validation/index.vue`, `treeview.vue`, `datatable.vue`, `gantt.vue`, `composite-input.vue`, `encryption.vue`) into per-section demo subcomponents and sample data files.
   - Evaluate shared chart helper/composable extraction for `KAreaChart.vue`, `KBarChart.vue`, and `KLineChart.vue`.
5. **Phase 5 — Large Test Suites & BDD Steps:**
   - Split Tier 4 test files (`reencryptDataset.*.spec.ts`, `inspectProject.*.spec.ts`, `tools.*.spec.ts`, `KDatatable.virtual.*.test.ts`, etc.) using `<stem>.<domain>.spec.ts` / `<stem>.<domain>.test.ts` naming, and split `tests/bdd/steps/components.steps.ts` into domain-scoped step files.

---

## 3. Acceptance & Verification Criteria

- [x] Phase 0: `scanner.ts` tracks `export ... from` re-export edges so facade modules preserve `ProjectGraph` (`scope: "slice"`) connectivity.
- [x] Phase 1 (`@katlux/mcp`), Phase 3 (`@katlux/toolkit` & scripts), Phase 4 (Showcase `.vue` pages), and Phase 5 (Test/BDD specs) split into cohesive submodules (`<= 500` lines target) with zero circular imports.
- [x] Phase 2 (`@katlux/providers`): Pure stateless helpers extracted cleanly without breaking class inheritance, `protected` overrides, or adding multi-hop state indirection.
- [x] All split test files preserve `<stem>.<domain>.(spec|test).ts` naming for `collectRelatedTests` compatibility.
- [x] Public package exports, barrel files, Nuxt auto-imports (`K*`, `C*`, `E*`, composables), and `@katlux/mcp` manifest builds remain 100% backward-compatible.
- [x] Affected package test suites, package builds (`npm run build:packages`), and typechecks across `root`, `@katlux/providers`, and `@katlux/mcp` pass cleanly (note: `npm run ai:check` reports 2 pre-existing errors in untouched `KGantt.logic.spec.ts` and `useKatluxForm.spec.ts` under `@katlux/showcase`).

## 4. Completion Summary (Verified)

- **Phases 0–4 (Source, Scripts & Showcase `.vue` Pages):** Completed and verified across `@katlux/mcp`, `@katlux/providers` (`_getEncryptionHost()` adapter preserves `protected` encryption hooks), `@katlux/toolkit` (`locales/`, `virtualDataset/`, `bin/`), `publish.mjs` (`scripts/release/`), `apps/showcase` pages/layouts, and `@katlux/block-charts` (`KAreaChart`, `KBarChart`, `KLineChart`).
- **Phase 5 (BDD & Tier 4 Tests):**
  - `tests/bdd/steps/components*.steps.ts`: split and verified with `npm run bdd:gen` (exit 0).
  - `packages/katlux-mcp` tests (`inspectProject*.spec.ts`, `tools*.spec.ts`): `18 passed (18) | 323 passed (323)` via `npm run ai:test -- packages/katlux-mcp`.
  - `packages/katlux-providers` tests (all 7 split encryption/queue spec groups + `_getEncryptionHost()` integration): `105 passed (105) | 1163 passed (1163)` via `npm run ai:test -- packages/katlux-providers`.
  - Root Batch 3 tests (`tests/toolkit/KDatatable.virtual*.test.ts`, `tests/toolkit/useKatluxForm.integration*.test.ts`, `tests/release/publish*.test.ts`): `11 passed (11) | 85 passed (85)` via `npm run ai:test`.
- **Package Builds & Typecheck:** `npm run build -w @katlux/providers` and prior `npm run build:packages` succeeded cleanly; `root`, `@katlux/providers`, and `@katlux/mcp` pass with 0 TypeScript errors in `npm run ai:check`.

