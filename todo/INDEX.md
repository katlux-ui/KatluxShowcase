# Katlux Task & Engineering Index

> **AI Agent Notice**: This file is the single master registry. Do **not** read archive directories or past milestone files unless specifically asked. To work on an item, read **only** its linked atomic task spec file in `todo/tasks/`.

---

## 1. Feature Backlog

| ID | Status | Target Milestone | Component / Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `[TASK-006]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers`, `@katlux/toolkit` | WebSocket / SSE Real-time Reactive Provider & Tag Broadcast Architecture | [TASK-006](tasks/TASK-006-websocket-sse-reactive-provider.md) |
| `[TASK-008]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/presets`, `@katlux/showcase` | Preset Visual Playground & Live Token Export | [TASK-008](tasks/TASK-008-preset-visual-playground.md) |
| `[TASK-011]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/presets` | Investigation: Standalone Vue 3 Support Without Nuxt (CSR-Only, No SSR) | [TASK-011](tasks/TASK-011-standalone-vue3-support.md) |
| `[TASK-013]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` | Server-Side Distributed Cache Integrations (Redis, Key-Value DB, Nitro Unstorage) | [TASK-013](tasks/TASK-013-distributed-cache-integrations.md) |
| `[TASK-020]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Built-in Interactive Column Sorting UI (Single & Multi-Sort with Baseline State) | [TASK-020](tasks/TASK-020-datatable-column-sorting-ui.md) |
| `[TASK-021]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Responsive Card / Stacked Layout Mode | [TASK-021](tasks/TASK-021-datatable-mobile-card-layout.md) |
| `[TASK-022]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Master-Detail & Expandable Row Details Mode | [TASK-022](tasks/TASK-022-datatable-expandable-row-details.md) |
| `[TASK-064]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/toolkit`, `@katlux/providers` | Service-Agnostic Map Component (`<KMap>`) & Provider Architecture (`AMapProvider`) | [TASK-064](tasks/TASK-064-agnostic-map-component-and-provider-architecture.md) |
| `[TASK-065]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/toolkit` | Universal Video Player Component (`<KVideo>`) & Streaming Architecture | [TASK-065](tasks/TASK-065-kvideo-component-and-streaming-architecture.md) |
| `[TASK-066]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/toolkit`, `@katlux/providers` | WebRTC Real-Time Media Composable (`useWebRTC`) & Zero-Trust E2EE Stream Encryption | [TASK-066](tasks/TASK-066-webrtc-composable-and-e2ee-stream-encryption.md) |
| `[TASK-067]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/presets`, `apps/showcase` | New Presets Suite: Glassmorphic, Old-School, and Flat | [TASK-067](tasks/TASK-067-new-presets-glassmorphic-old-school-flat.md) |
| `[TASK-068]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `apps/showcase` | KIcon Multi-Color Brand Icons & Dynamic Component Support | [TASK-068](tasks/TASK-068-kicon-brand-icons-and-component-support.md) |
| `[TASK-069]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit` | KGantt Mouse Drag-to-Pan (Move Timeline by Mouse Drag When Zoomed) | [TASK-069](tasks/TASK-069-kgantt-mouse-drag-to-pan-timeline.md) |
| `[TASK-070]` | `[ ] TODO` | `v0.3.0-alpha` | `apps/showcase` | Add Script Setup Sections to Component Examples Across Showcase Docs | [TASK-070](tasks/TASK-070-showcase-docs-add-script-sections-to-examples.md) |
| `[TASK-076]` | `PAUSED (Feature Freeze)` | `v0.4.0-alpha` | `apps/showcase` | Add Interactive Playground Examples to `/home/getting-started` | [TASK-076](tasks/TASK-076-getting-started-interactive-playground-examples.md) |
| `[TASK-078]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/mcp-core` | Static Pinia Store Analyzer & Reactive Variable-to-Component Flow Indexing in `@katlux/mcp-core` | [TASK-078](tasks/TASK-078-static-pinia-store-analyzer-reactive-variable-to-component-flow-.md) |
| `[TASK-081]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` (`packages/katlux-providers/**`), `@katlux/mcp-core` (`packages/katlux-mcp-core/**`), `.agents/skills/katlux-providers/**`, `apps/showcase/**` | Client-Side DataProvider Pre-Sorted Indexes, Web Worker Sorting, and Cache Synchronization | [TASK-081](tasks/TASK-081-client-side-dataprovider-pre-sorted-indexes-web-worker-sorting-a.md) |
| `[TASK-112]` | `[ ] TODO` | `v0.4.0-alpha` | tests/toolkit/**, presets/** | Create Preset Validation Tool for Built-in and 3rd-Party Custom Presets | [TASK-112](tasks/TASK-112-create-preset-validation-tool-for-built-in-and-3rd-party-custom.md) |
| `[TASK-116]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit` | KDrawer Sliding Overlay Panel Component | [TASK-116](tasks/TASK-116-kdrawer-sliding-overlay-panel.md) |
| `[TASK-117]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit` | KColorPicker Component (Native Browser Wrapper & Swatches) | [TASK-117](tasks/TASK-117-kcolorpicker-component.md) |
| `[BUG-123]` | `[ ] TODO` | `v0.5.0-opensource` | `packages/katlux-mcp-*/bin/*.mjs` | Bugfix: Use pathToFileURL in MCP server bin entrypoints for Windows ESM | [BUG-123](tasks/BUG-123-bugfix-use-pathtofileurl-in-mcp-server-bin-entrypoints-for-windo.md) |
| `[TASK-184]` | `[x] CLOSED` | `post-opensource` | — | Audit superficial branch coverage tests, expand package thresholds, and review commit b75c946 (Umbrella Tracker) | [TASK-184](tasks/TASK-184-audit-superficial-branch-coverage-tests-expand-package-threshold.md) |
| `[TASK-184-01]` | `[x] CLOSED` | `post-opensource` | `@katlux/providers` | Review and remediate unintended production code change in encryptionBatchHelpers | [TASK-184-01](tasks/TASK-184-01-review-and-remediate-encryption-batch-helpers-change.md) |
| `[TASK-184-02]` | `[x] CLOSED` | `post-opensource` | `@katlux/providers` | Audit and strengthen DataProvider branch coverage specs | [TASK-184-02](tasks/TASK-184-02-audit-strengthen-dataprovider-branch-coverage-specs.md) |
| `[TASK-184-03]` | `[x] CLOSED` | `post-opensource` | `@katlux/providers` | Audit and strengthen EncryptionProvider branch coverage specs | [TASK-184-03](tasks/TASK-184-03-audit-strengthen-encryptionprovider-branch-coverage-specs.md) |
| `[TASK-184-04]` | `[x] CLOSED` | `post-opensource` | `@katlux/providers` | Audit and strengthen CacheProvider, RequestProvider, and utils branch coverage specs | [TASK-184-04](tasks/TASK-184-04-audit-strengthen-cache-request-utils-branch-coverage-specs.md) |
| `[TASK-184-05]` | `[x] CLOSED` | `post-opensource` | `@katlux/toolkit` | Audit and strengthen @katlux/toolkit branch coverage specs | [TASK-184-05](tasks/TASK-184-05-audit-strengthen-toolkit-branch-coverage-specs.md) |
| `[TASK-184-06]` | `[x] CLOSED` | `post-opensource` | Monorepo | Expand Vitest per-package coverage thresholds across all 9 packages | [TASK-184-06](tasks/TASK-184-06-expand-vitest-per-package-coverage-thresholds-all-9-packages.md) |
| `[TASK-187]` | `[x] CLOSED` | `v0.5.0-opensource` | — | Fix npm latest tag for @katlux/toolkit contradicting README and SECURITY.md | [TASK-187](tasks/TASK-187-fix-npm-latest-tag-for-katlux-toolkit-contradicting-readme-and-s.md) |
| `[TASK-188]` | `[x] CLOSED` | `v0.5.0-opensource` | — | Update outdated CHANGELOG.md, SECURITY.md, and CONTRIBUTING.md documentation | [TASK-188](tasks/TASK-188-update-outdated-changelog-md-security-md-and-contributing-md-doc.md) |
| `[TASK-189]` | `[x] CLOSED` | `post-opensource` | scripts/audit-test-coverage.mjs, package.json | Expand zero-warnings test hook, keyboard navigation tests, and coverage audit script (Umbrella Tracker) | [TASK-189](tasks/TASK-189-expand-zero-warnings-test-hook-keyboard-navigation-tests-and-cov.md) |
| `[TASK-190]` | `[x] CLOSED` | `v0.5.0-opensource` | — | Fix Windows CRLF handling in .gitattributes and MCP manifest generator scripts | [TASK-190](tasks/TASK-190-fix-windows-crlf-handling-in-gitattributes-and-mcp-manifest-gene.md) |
| `[TASK-191]` | `[x] CLOSED` | `post-opensource` | — | Fix BDD step weaknesses (self-comparisons, mock classes, chart assertions, audit script, BUG-087) | [TASK-191](tasks/TASK-191-fix-bdd-step-weaknesses-self-comparisons-mock-classes-chart-asse.md) |
| `[TASK-193]` | `[ ] TODO` | `post-opensource` | — | Address minor evaluation issues (Umbrella Tracker) | [TASK-193](tasks/TASK-193-address-minor-evaluation-issues-e2e-guards-lint-warnings-prerend.md) |
| `[TASK-193-01]` | `[x] CLOSED` | `v0.5.0-alpha` | tests/e2e | Fix E2E post-interaction assertions and remove isVisible() guards | [TASK-193-01](tasks/TASK-193-01-fix-e2e-post-interaction-assertions-and-remove-isvisible-guards.md) |
| `[TASK-193-02]` | `[x] CLOSED` | `v0.5.0-alpha` | eslint | Fix ESLint config scoping bugs and promote low-volume correctness lint rules (Phase 1 of 24-rule audit) | [TASK-193-02](tasks/TASK-193-02-review-and-promote-or-fix-the-24-warning-level-lint-rules-hidden.md) |
| `[TASK-193-03]` | `[ ] TODO` | `v0.5.0-alpha` | @katlux/showcase | Fail build on Nuxt prerender errors to prevent production 404s | [TASK-193-03](tasks/TASK-193-03-fail-build-on-nuxt-prerender-errors-to-prevent-production-404s.md) |
| `[TASK-193-04]` | `[ ] TODO` | `v0.5.0-alpha` | @katlux/mcp-workflow | Strengthen the one task, one topic workflow gate beyond a size heuristic | [TASK-193-04](tasks/TASK-193-04-strengthen-the-one-task-one-topic-workflow-gate-beyond-a-size-he.md) |
| `[TASK-193-05]` | `[ ] TODO` | `v0.5.0-alpha` | todo/archive | Clean up local machine links across 63 archived todo files | [TASK-193-05](tasks/TASK-193-05-clean-up-local-machine-links-across-63-archived-todo-files.md) |
| `[TASK-193-06]` | `[ ] TODO` | `v0.5.0-alpha` | repository | Remove committed bundle-report.html and prevent re-commit | [TASK-193-06](tasks/TASK-193-06-remove-committed-bundle-report-html-and-prevent-re-commit.md) |
| `[TASK-193-07]` | `[x] CLOSED` | `v0.5.0-alpha` | eslint | Fix and promote ESLint import-hygiene rules (import/first, import/no-duplicates, consistent-type-imports) | [TASK-193-07](tasks/TASK-193-07-fix-and-promote-eslint-import-hygiene-rules-import-first-import.md) |
| `[TASK-193-08]` | `[x] CLOSED` | `v0.5.0-alpha` | eslint | Fix and promote ESLint control-flow, regex, and prefer-const rules | [TASK-193-08](tasks/TASK-193-08-fix-and-promote-eslint-control-flow-regex-and-prefer-const-rules.md) |
| `[TASK-193-09]` | `[x] CLOSED` | `v0.5.0-alpha` | eslint | Fix and promote TypeScript type-safety lint rules (no-empty-object-type, no-unsafe-function-type, no-dynamic-delete) | [TASK-193-09](tasks/TASK-193-09-fix-and-promote-typescript-type-safety-lint-rules-no-empty-objec.md) |
| `[TASK-193-10]` | `[x] CLOSED` | `v0.5.0-alpha` | eslint | Fix and promote @typescript-eslint/unified-signatures lint rule | [TASK-193-10](tasks/TASK-193-10-fix-and-promote-typescript-eslint-unified-signatures-lint-rule.md) |
| `[TASK-193-11]` | `[x] CLOSED` | `v0.5.0-alpha` | eslint | Clean up and promote @typescript-eslint/no-unused-vars across workspace | [TASK-193-11](tasks/TASK-193-11-clean-up-and-promote-typescript-eslint-no-unused-vars-across-wor.md) |
| `[TASK-193-12]` | `[x] CLOSED` | `v0.5.0-alpha` | eslint | Address @typescript-eslint/no-explicit-any debt and define test vs runtime lint policy | [TASK-193-12](tasks/TASK-193-12-address-typescript-eslint-no-explicit-any-debt-and-define-test-v.md) |
| `[TASK-193-13]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/mcp-core, @katlux/mcp-helper | Eliminate no-explicit-any in @katlux/mcp-core and @katlux/mcp-helper runtime src | [TASK-193-13](tasks/TASK-193-13-eliminate-no-explicit-any-in-katlux-mcp-core-and-katlux-mcp-help.md) |
| `[TASK-193-14]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/preset-modern | Eliminate no-explicit-any in @katlux/preset-modern runtime src | [TASK-193-14](tasks/TASK-193-14-eliminate-no-explicit-any-in-katlux-preset-modern-runtime-src.md) |
| `[TASK-193-15]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/block-charts | Eliminate no-explicit-any in @katlux/block-charts runtime src | [TASK-193-15](tasks/TASK-193-15-eliminate-no-explicit-any-in-katlux-block-charts-runtime-src.md) |
| `[TASK-193-16]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/providers | Eliminate no-explicit-any in @katlux/providers CacheProvider and RequestProvider | [TASK-193-16](tasks/TASK-193-16-eliminate-no-explicit-any-in-katlux-providers-cacheprovider-and.md) |
| `[TASK-193-17]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/providers | Eliminate no-explicit-any in @katlux/providers types, utils, hydration, and declarations | [TASK-193-17](tasks/TASK-193-17-eliminate-no-explicit-any-in-katlux-providers-types-utils-hydrat.md) |
| `[TASK-193-18]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/providers | Eliminate no-explicit-any in @katlux/providers DataProvider | [TASK-193-18](tasks/TASK-193-18-eliminate-no-explicit-any-in-katlux-providers-dataprovider.md) |
| `[TASK-193-19]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/providers | Eliminate no-explicit-any in @katlux/providers EncryptionProvider core ciphers and helpers | [TASK-193-19](tasks/TASK-193-19-eliminate-no-explicit-any-in-katlux-providers-encryptionprovider.md) |
| `[TASK-193-20]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/providers | Eliminate no-explicit-any in @katlux/providers EncryptionProvider keyManager, searchIndex, and reencrypt | [TASK-193-20](tasks/TASK-193-20-eliminate-no-explicit-any-in-katlux-providers-encryptionprovider.md) |
| `[TASK-193-21]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/toolkit | Eliminate no-explicit-any in @katlux/toolkit types and composables | [TASK-193-21](tasks/TASK-193-21-eliminate-no-explicit-any-in-katlux-toolkit-types-and-composable.md) |
| `[TASK-193-22]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/toolkit | Eliminate no-explicit-any in @katlux/toolkit hydration, plugins, directives, server, and utils | [TASK-193-22](tasks/TASK-193-22-eliminate-no-explicit-any-in-katlux-toolkit-hydration-plugins-di.md) |
| `[TASK-193-23]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/toolkit | Eliminate no-explicit-any in @katlux/toolkit data, tree, and gantt runtime components | [TASK-193-23](tasks/TASK-193-23-eliminate-no-explicit-any-in-katlux-toolkit-data-tree-and-gantt.md) |
| `[TASK-193-24]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/toolkit | Eliminate no-explicit-any in @katlux/toolkit form, tab, and overlay runtime components | [TASK-193-24](tasks/TASK-193-24-eliminate-no-explicit-any-in-katlux-toolkit-form-tab-and-overlay.md) |
| `[TASK-193-25]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/toolkit | Eliminate no-explicit-any in @katlux/toolkit default preset data, tree, and gantt components | [TASK-193-25](tasks/TASK-193-25-eliminate-no-explicit-any-in-katlux-toolkit-default-preset-data.md) |
| `[TASK-193-26]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/toolkit | Eliminate no-explicit-any in @katlux/toolkit default preset form and feedback components | [TASK-193-26](tasks/TASK-193-26-eliminate-no-explicit-any-in-katlux-toolkit-default-preset-form.md) |
| `[TASK-193-27]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/showcase | Eliminate no-explicit-any in @katlux/showcase components, layouts, server, and utils | [TASK-193-27](tasks/TASK-193-27-eliminate-no-explicit-any-in-katlux-showcase-components-layouts.md) |
| `[TASK-193-28]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/showcase | Eliminate no-explicit-any in @katlux/showcase component documentation pages | [TASK-193-28](tasks/TASK-193-28-eliminate-no-explicit-any-in-katlux-showcase-component-documenta.md) |
| `[TASK-193-29]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/showcase | Eliminate no-explicit-any in @katlux/showcase blocks, providers, and presetting pages | [TASK-193-29](tasks/TASK-193-29-eliminate-no-explicit-any-in-katlux-showcase-blocks-providers-an.md) |
| `[TASK-199]` | `[ ] TODO` | `post-opensource` | — | Fix migration tool regenerating unbound envelopes | [TASK-199](tasks/TASK-199-fix-migration-tool-regenerating-unbound-envelopes.md) |
| `[TASK-207]` | `[ ] TODO` | `v0.5.0-opensource` | — | Remove useRuntimeConfig().public.dataEncryptionKey from three doc files | [TASK-207](tasks/TASK-207-remove-useruntimeconfig-public-dataencryptionkey-from-three-doc.md) |
| `[TASK-208]` | `[ ] TODO` | `v0.5.0-opensource` | `@katlux/providers`, `@katlux/toolkit` | Remove loadMore and hasMore from DataProviders, docs, and tests | [TASK-208](tasks/TASK-208-remove-loadmore-and-hasmore-from-dataproviders-docs-and-tests.md) |
| `[TASK-209]` | `[x] CLOSED` | `v0.5.0-opensource` | `@katlux/block-charts`, `@katlux/block-ecommerce`, `@katlux/preset-modern`, `@katlux/preset-dark` | Move 124 orphaned package unit tests from src/ into tests/ | [TASK-209](tasks/TASK-209-move-124-orphaned-package-unit-tests-from-src-into-tests.md) |
| `[TASK-210]` | `[ ] TODO` | `v0.5.0-opensource` | `@katlux/providers` | SECURITY: Enforce KDF iteration floor on write and respect constructor kdfIterations | [TASK-210](tasks/TASK-210-security-enforce-kdf-iteration-floor-on-write-and-respect-constr.md) |
| `[TASK-211]` | `[ ] TODO` | `v0.5.0-opensource` | `@katlux/providers` | SECURITY: Restrict hmacKey search token generation to explicitly indexed fields | [TASK-211](tasks/TASK-211-security-restrict-hmackey-search-token-generation-to-explicitly.md) |
| `[TASK-212]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Bound encrypted server pagination refills and expose approximate total semantics | [TASK-212](tasks/TASK-212-bound-encrypted-server-pagination-refills-and-expose-approximate.md) |
| `[TASK-213]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Fix minor encrypted search edge cases (encrypted sort, null checks, post-normalization length) | [TASK-213](tasks/TASK-213-fix-minor-encrypted-search-edge-cases-encrypted-sort-null-checks.md) |
| `[TASK-214]` | `[ ] TODO` | `post-opensource` | `@katlux/toolkit`, `@katlux/providers` | Remove stale KProductItemData/KProductRowAction imports and verify server fetchAll() contract | [TASK-214](tasks/TASK-214-remove-stale-kproductitemdata-kproductrowaction-imports-and-veri.md) |
| `[TASK-215]` | `[ ] TODO` | `post-opensource` | `@katlux/mcp-workflow` | Security: Pin root, enforce timeout, and mark untrusted output in workflow_task runCheck | [TASK-215](tasks/TASK-215-security-pin-root-enforce-timeout-and-mark-untrusted-output-in-w.md) |
| `[TASK-216]` | `[ ] TODO` | `post-opensource` | `scripts/`, `todo/` | Fix ai-test --changed 0-test pass, archive DEBT-048, and scan dist/ for hardcoded passwords | [TASK-216](tasks/TASK-216-fix-ai-test-changed-0-test-pass-archive-debt-048-and-scan-dist-f.md) |
| `[TASK-217]` | `[ ] TODO` | `v0.5.0-opensource` | — | Open-Source Release Readiness (Umbrella Tracker) | [TASK-217](tasks/TASK-217-open-source-release-readiness-umbrella-tracker.md) |
| `[TASK-220]` | `[ ] TODO` | `post-opensource` | `@katlux/providers`, `block-charts`, `block-gantt` | Add progressive zoom, grouping, and windowed detail fetching for Charts, Gantt, and DataProviders | [TASK-220](tasks/TASK-220-add-progressive-zoom-grouping-and-windowed-detail-fetching-for-c.md) |
| `[TASK-220-01]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Add windowed range and progressive granularity/grouping query support to DataProviders | [TASK-220-01](tasks/TASK-220-01-add-windowed-range-and-progressive-granularity-grouping-query-su.md) |
| `[TASK-220-02]` | `[ ] TODO` | `post-opensource` | `block-charts` | Integrate progressive zoom-in detail loading and dynamic grouping into block-charts | [TASK-220-02](tasks/TASK-220-02-integrate-progressive-zoom-in-detail-loading-and-dynamic-groupin.md) |
| `[TASK-220-03]` | `[ ] TODO` | `post-opensource` | `block-gantt` | Add progressive time-scale zooming and grouping detail loading to Gantt | [TASK-220-03](tasks/TASK-220-03-add-progressive-time-scale-zooming-and-grouping-detail-loading-t.md) |
| `[TASK-221]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Standardize package-level types.ts at root of @katlux/providers | [TASK-221](tasks/TASK-221-standardize-package-level-types-ts-at-root-of-katlux-providers.md) |
| `[TASK-222]` | `[ ] TODO` | `post-opensource` | `@katlux/block-charts` | Standardize package-level types.ts at root of @katlux/block-charts | [TASK-222](tasks/TASK-222-standardize-package-level-types-ts-at-root-of-katlux-block-charts.md) |
| `[TASK-223]` | `[ ] TODO` | `post-opensource` | `@katlux/block-ecommerce` | Standardize package-level types.ts at root of @katlux/block-ecommerce | [TASK-223](tasks/TASK-223-standardize-package-level-types-ts-at-root-of-katlux-block-ecommerce.md) |
| `[TASK-224]` | `[ ] TODO` | `post-opensource` | `@katlux/preset-modern` | Standardize package-level types.ts at root of @katlux/preset-modern | [TASK-224](tasks/TASK-224-standardize-package-level-types-ts-at-root-of-katlux-preset-modern.md) |
| `[TASK-225]` | `[ ] TODO` | `post-opensource` | `@katlux/preset-dark` | Standardize package-level types.ts at root of @katlux/preset-dark | [TASK-225](tasks/TASK-225-standardize-package-level-types-ts-at-root-of-katlux-preset-dark.md) |
| `[TASK-226]` | `[ ] TODO` | `post-opensource` | `@katlux/mcp-core` | Standardize package-level types.ts at root of @katlux/mcp-core | [TASK-226](tasks/TASK-226-standardize-package-level-types-ts-at-root-of-katlux-mcp-core.md) |
| `[TASK-227]` | `[ ] TODO` | `post-opensource` | `@katlux/mcp-helper` | Standardize package-level types.ts at root of @katlux/mcp-helper | [TASK-227](tasks/TASK-227-standardize-package-level-types-ts-at-root-of-katlux-mcp-helper.md) |
| `[TASK-228]` | `[ ] TODO` | `post-opensource` | `@katlux/mcp-workflow` | Standardize package-level types.ts at root of @katlux/mcp-workflow | [TASK-228](tasks/TASK-228-standardize-package-level-types-ts-at-root-of-katlux-mcp-workflow.md) |
| `[TASK-229]` | `[ ] TODO` | `v0.5.0-opensource` | `@katlux/mcp-core` | Security: Bound regex/parsing CPU time and JSON nesting depth | [TASK-229](tasks/TASK-229-security-bound-regex-parsing-cpu-time-and-json-nesting-depth.md) |
| `[TASK-230]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Move cleanupExpired() invocation out of ACacheProvider constructor into concrete subclasses | [TASK-230](tasks/TASK-230-move-cleanup-expired-out-of-acacheprovider-constructor.md) |
| `[TASK-231]` | `[ ] TODO` | `TBD` | — | Optional: Add Nitro GET-only caching and reduce cold-start CPU in showcase API handlers | [TASK-231](tasks/TASK-231-optional-add-nitro-get-only-caching-and-reduce-cold-start-cpu-in.md) |
| `[TASK-232]` | `[x] CLOSED` | `v0.5.0-alpha` | tests/setup.ts | Expand zero-warnings test hook in tests/setup.ts to all unit test files | [TASK-232](tasks/TASK-232-expand-zero-warnings-test-hook-in-tests-setup-ts-to-all-unit-tes.md) |
| `[TASK-233]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/toolkit | Expand keyboard navigation test coverage across toolkit components | [TASK-233](tasks/TASK-233-expand-keyboard-navigation-test-coverage-across-toolkit-componen.md) |
| `[TASK-233-01]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/toolkit | Add keyboard navigation tests for form and input toolkit components | [TASK-233-01](tasks/TASK-233-01-add-keyboard-navigation-tests-for-form-and-input-toolkit-compone.md) |
| `[TASK-233-02]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/toolkit | Add keyboard navigation tests for date and time toolkit components | [TASK-233-02](tasks/TASK-233-02-add-keyboard-navigation-tests-for-date-and-time-toolkit-componen.md) |
| `[TASK-233-03]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/toolkit | Add keyboard navigation tests for data display and tree toolkit components | [TASK-233-03](tasks/TASK-233-03-add-keyboard-navigation-tests-for-data-display-and-tree-toolkit.md) |
| `[TASK-233-04]` | `[x] CLOSED` | `v0.5.0-alpha` | @katlux/toolkit | Add keyboard navigation tests for feedback, overlay, and multi-tab toolkit components | [TASK-233-04](tasks/TASK-233-04-add-keyboard-navigation-tests-for-feedback-overlay-and-multi-tab.md) |
| `[TASK-234]` | `[x] CLOSED` | `v0.5.0-alpha` | scripts/audit-test-coverage.mjs, package.json | Update coverage audit script to measure real coverage and assertions and wire threshold script | [TASK-234](tasks/TASK-234-update-coverage-audit-script-to-measure-real-coverage-and-assert.md) |

---

## 2. Active Bugs & Defects

| ID | Priority | Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- |
| *(None)* | — | — | — | — |

---

## 3. Active Technical Debt

| ID | Priority | Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- |
| *(None)* | — | — | — | — |

---

## 4. Cold Storage & Archives

> **Archive Registry**: For full indexed catalogs of completed tasks, resolved bugs, technical debt items, and milestone release manifests, see the [Archive Master Index](archive/INDEX.md).

- **Archive Master Index**: [`todo/archive/INDEX.md`](archive/INDEX.md)
- **Milestone Release Archives**:
  - [v0.4.0-alpha WIP Task Index](archive/v0.4.0-alpha/INDEX.md) (with 44 closed specs in [`todo/archive/v0.4.0-alpha/tasks/`](archive/v0.4.0-alpha/tasks/))
  - [v0.3.0-alpha WIP Task Index](archive/v0.3.0-alpha/INDEX.md) (with 62 closed specs in [`todo/archive/v0.3.0-alpha/tasks/`](archive/v0.3.0-alpha/tasks/))
  - [v0.2.0-alpha Release Manifest & Task Index](archive/v0.2.0-alpha/INDEX.md) (with 65 closed specs in [`todo/archive/v0.2.0-alpha/tasks/`](archive/v0.2.0-alpha/tasks/))
  - [v0.1.1-alpha Release Manifest & Task Index](archive/v0.1.1-alpha/INDEX.md) (with 4 closed specs in [`todo/archive/v0.1.1-alpha/tasks/`](archive/v0.1.1-alpha/tasks/))
