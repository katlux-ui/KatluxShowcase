# DEBT-045: Explode Large Monolithic Files into Focused, Modular Submodules

| Metadata | Details |
| :--- | :--- |
| **Status** | `[ ] TODO` |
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

## 2. Execution Plan & Modularization Strategy

Target guideline: keep split modules cohesive and single-purpose (ideally `<= 400–500` lines per file) with zero circular imports and full backward compatibility for public exports and Nuxt auto-imports (following the facade pattern used in `DEBT-035`).

1. **Phase 1 — `@katlux/mcp` Tooling & Introspection (`inspectProject.ts`, `patterns.ts`, `scanner.ts`, `buildManifests.mjs`, `components.ts`, `typeAnalyzer.ts`)**:
   - Split `inspectProject.ts` (2,052 lines) into focused handlers per scope (`overview`, `stats`, `components`, `providers`, `presets`, `types`, `sql`, `slice`), shared output formatters/truncation, and git history utilities.
   - Split `scaffold/patterns.ts` and `scaffold/components.ts` into per-pattern/per-component template modules.
   - Split `scanner.ts` into file discovery/security filtering, JS/TS/Vue fact extraction, and cache/sync lifecycle.
2. **Phase 2 — `@katlux/providers` Services (`CSearchIndex.ts`, `CNodeCryptoEncryptionProvider.ts`, `AEncryptionProvider.ts`, `CAPIFlatClientDataProvider.ts`, `CTreeClientDataProvider.ts`, `CFlatClientDataProvider.ts`, `CAPITreeClientDataProvider.ts`, `RequestProvider.ts`, `RequestQueue.ts`, `reencryptDataset.ts`)**:
   - Extract domain-specific helpers (e.g., normalization/trigram/blind-index primitives from `CSearchIndex.ts`; key derivation, envelope serialization, and field transforms from `AEncryptionProvider.ts` / `CNodeCryptoEncryptionProvider.ts`).
   - Extract shared pagination/batch/cache/decryption helpers across `*DataProvider` classes while preserving public `C*` class surfaces and Nuxt auto-imports.
   - Separate `RequestQueue` storage/serialization and retry/encryption replay from `RequestProvider` deduplication/SSR context handling.
3. **Phase 3 — `@katlux/toolkit` & Release Scripts (`useVirtualDataset.ts`, `locales.ts`, `ai-tokens.mjs`, `publish.mjs`)**:
   - Split `useVirtualDataset.ts` into windowing/scroll calculation, provider bridge sync, row cache lifecycle, and selection helpers.
   - Split `locales.ts` into per-locale dictionaries (`en`, `tr`, etc.) re-exported from a thin registry.
   - Split `publish.mjs` and `ai-tokens.mjs` into CLI arg parsing, workspace discovery, and phase runners.
4. **Phase 4 — Showcase Pages & Block Charts (`apps/showcase/pages/**`, `K*Chart.vue`)**:
   - Decompose >900-line showcase pages (`directives/validation/index.vue`, `treeview.vue`, `datatable.vue`, `gantt.vue`, `composite-input.vue`) into per-section demo subcomponents and sample data files.
   - Evaluate shared chart composable/helper extraction for `KAreaChart.vue`, `KBarChart.vue`, and `KLineChart.vue`.
5. **Phase 5 — Large Test Suites & BDD Steps**:
   - Split `reencryptDataset.spec.ts`, `inspectProject.spec.ts`, `tools.spec.ts`, `KDatatable.virtual.test.ts`, and `tests/bdd/steps/components.steps.ts` into domain-scoped test/step files with shared local fixtures where appropriate.

---

## 3. Acceptance & Verification Criteria

- [ ] File-size audit baseline recorded and kept current as splits land.
- [ ] All Tier 1 (`>= 1,000` lines) and Tier 2 (`800–999` lines) source files are exploded into cohesive submodules (`<= 500` lines target) with zero circular imports.
- [ ] Oversized Showcase `.vue` pages and Tier 4 test/BDD step files are decomposed into focused subcomponents/spec files.
- [ ] Public package exports, barrel files, Nuxt auto-imports (`K*`, `C*`, `E*`), and `@katlux/mcp` manifest builds remain 100% backward-compatible.
- [ ] All affected package test suites (`npm run ai:test -- <spec>`) and `npm run ai:check` pass cleanly across all 4 monorepo targets after each split batch.

