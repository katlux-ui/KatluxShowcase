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
| `[TASK-146]` | `[~] IN PROGRESS` | `v0.5.0-opensource` | docs | Align encryption-*.md documentation with actual provider implementation | [TASK-146](tasks/TASK-146-align-encryption-md-documentation-with-actual-provider-implement.md) |
| `[TASK-161]` | `[ ] TODO` | `post-opensource` | — | Implement chunk/batch eviction in CFlatClientDataProvider and type maxCachedBatches | [TASK-161](tasks/TASK-161-implement-chunk-batch-eviction-in-cflatclientdataprovider-and-ty.md) |
| `[TASK-162]` | `[x] CLOSED` | `post-opensource` | — | Fix quadratic tree ingestion and preserve user-collapsed nodes on chunk updates | [TASK-162](tasks/TASK-162-fix-quadratic-tree-ingestion-and-preserve-user-collapsed-nodes-o.md) |
| `[TASK-164]` | `[ ] TODO` | `post-opensource` | — | Fix minor evaluation issues (range shortcut, sparse buffer, stream debounce/flicker, locale, dedup key, SSR guard, _rangeCache) | [TASK-164](tasks/TASK-164-fix-minor-evaluation-issues-range-shortcut-sparse-buffer-stream.md) |
| `[TASK-165]` | `[x] CLOSED` | `post-opensource` | — | Fix virtual mode keyboard navigation total count on server providers | [TASK-165](tasks/TASK-165-fix-virtual-mode-keyboard-navigation-total-count-on-server-provi.md) |
| `[TASK-166]` | `[ ] TODO` | `post-opensource` | — | Deduplicate and prioritize window fetch queue in useVirtualDataset | [TASK-166](tasks/TASK-166-deduplicate-and-prioritize-window-fetch-queue-in-usevirtualdatas.md) |
| `[TASK-167]` | `[ ] TODO` | `post-opensource` | — | Surface window fetch errors and clear permanent skeleton in useVirtualDataset | [TASK-167](tasks/TASK-167-surface-window-fetch-errors-and-clear-permanent-skeleton-in-usev.md) |
| `[TASK-168]` | `[x] CLOSED` | `post-opensource` | — | Fix KDatePicker timezone/SSR day-shifting and add date-only value mode | [TASK-168](tasks/TASK-168-fix-kdatepicker-timezone-ssr-day-shifting-and-add-date-only-valu.md) |
| `[TASK-169]` | `[ ] TODO` | `post-opensource` | — | Emit model update when clearing KDatePicker input in single mode | [TASK-169](tasks/TASK-169-emit-model-update-when-clearing-kdatepicker-input-in-single-mode.md) |
| `[TASK-170]` | `[ ] TODO` | `post-opensource` | — | Enforce disabled days and min/max bounds in KCalendarMonth logic and keyboard navigation | [TASK-170](tasks/TASK-170-enforce-disabled-days-and-min-max-bounds-in-kcalendarmonth-logic.md) |
| `[TASK-171]` | `[x] CLOSED` | `post-opensource` | — | Implement indeterminate state, symmetric cascading, and unloaded server children in tree selection | [TASK-171](tasks/TASK-171-implement-indeterminate-state-symmetric-cascading-and-unloaded-s.md) |
| `[TASK-172]` | `[x] CLOSED` | `post-opensource` | — | Fix compatibility layer emitting legacy events twice in KDataIterator and KTreePicker | [TASK-172](tasks/TASK-172-fix-compatibility-layer-emitting-legacy-events-twice-in-kdataite.md) |
| `[TASK-173]` | `[x] CLOSED` | `post-opensource` | — | Fix dataset-wide bulk actions receiving empty array and missing idKey in KBulkActions | [TASK-173](tasks/TASK-173-fix-dataset-wide-bulk-actions-receiving-empty-array-and-missing.md) |
| `[TASK-174]` | `[x] CLOSED` | `v0.5.0-opensource` | — | SECURITY: Replace regex-based sanitizeHtml with SSR-safe strict SVG/HTML allowlist | [TASK-174](tasks/TASK-174-security-replace-regex-based-sanitizehtml-with-dompurify-or-domp.md) |
| `[TASK-175]` | `[x] CLOSED` | `post-opensource` | — | Fix minor evaluation issues (warnings, date format/overflow, KDataIterator init, deepClone, duplicate emit, any count) | [TASK-175](tasks/TASK-175-fix-minor-evaluation-issues-warnings-date-format-overflow-kdatai.md) |
| `[TASK-176]` | `[ ] TODO` | `v0.5.0-opensource` | `@katlux/mcp-core` | Security: Bind git to pinned root .git and reject filter.*/gpg.* configs | [TASK-176](tasks/TASK-176-security-bind-git-to-pinned-root-git-and-reject-filter-gpg-confi.md) |
| `[TASK-178]` | `[ ] TODO` | `post-opensource` | `@katlux/mcp-workflow` | Security: Enforce server-side acceptance and close gates in workflowTask | [TASK-178](tasks/TASK-178-security-enforce-server-side-acceptance-and-close-gates-in-workf.md) |
| `[TASK-179]` | `[ ] TODO` | `v0.5.0-opensource` | `@katlux/mcp-core` | Security: Block UNC and device paths in file-content import resolution | [TASK-179](tasks/TASK-179-security-block-unc-and-device-paths-in-file-content-import-resol.md) |
| `[TASK-180]` | `[ ] TODO` | `v0.5.0-opensource` | `@katlux/mcp-core` & `@katlux/mcp-workflow` | Security: Enforce path confinement on all derived paths and symlink targets | [TASK-180](tasks/TASK-180-security-enforce-path-confinement-on-all-derived-paths-and-symli.md) |
| `[TASK-181]` | `[ ] TODO` | `post-opensource` | `apps/showcase`, `@katlux/mcp-helper`, `.agents/skills` | Document protected methods of extensible classes in docs, MCP manifests, and skills | [TASK-181](tasks/TASK-181-document-protected-methods-in-docs-mcp-and-skills.md) |
| `[TASK-181]` | `[ ] TODO` | `post-opensource` | `@katlux/mcp-core` | Security: Bound regex/parsing CPU time and JSON nesting depth | [TASK-181](tasks/TASK-181-security-bound-regex-parsing-cpu-time-and-json-nesting-depth.md) |
| `[TASK-182]` | `[ ] TODO` | `post-opensource` | `@katlux/mcp-core` & `@katlux/mcp-*` | Security: Address minor hardening, redaction, and npm packaging issues | [TASK-182](tasks/TASK-182-security-address-minor-hardening-redaction-and-npm-packaging-iss.md) |
| `[TASK-182-01]` | `[x] CLOSED` | `v0.5.0-opensource` | @katlux/mcp-core | Security: Block NTFS ADS and home-dir roots, inline untrusted tags, and expand redaction | [TASK-182-01](tasks/TASK-182-01-security-block-ntfs-ads-and-home-dir-roots-inline-untrusted-tags.md) |
| `[TASK-182-02]` | `[ ] TODO` | `v0.5.0-opensource` | @katlux/toolkit & @katlux/mcp-* | Deprecate legacy @katlux/mcp on npm and align katlux-ai-init version pinning | [TASK-182-02](tasks/TASK-182-02-deprecate-legacy-katlux-mcp-on-npm-and-align-katlux-ai-init-vers.md) |
| `[TASK-183]` | `[ ] TODO` | `v0.5.0-opensource` | — | Fix HEAD typecheck/test failures and split e2e/BDD into separate CI job | [TASK-183](tasks/TASK-183-fix-head-typecheck-test-failures-and-split-e2e-bdd-into-separate.md) |
| `[TASK-184]` | `[ ] TODO` | `post-opensource` | — | Audit superficial branch coverage tests, expand package thresholds, and review commit b75c946 | [TASK-184](tasks/TASK-184-audit-superficial-branch-coverage-tests-expand-package-threshold.md) |
| `[TASK-186]` | `[ ] TODO` | `v0.5.0-opensource` | — | Remove route-level cache from showcase write endpoints and cache GET only | [TASK-186](tasks/TASK-186-remove-route-level-cache-from-showcase-write-endpoints-and-cache.md) |
| `[TASK-187]` | `[ ] TODO` | `v0.5.0-opensource` | — | Fix npm latest tag for @katlux/toolkit contradicting README and SECURITY.md | [TASK-187](tasks/TASK-187-fix-npm-latest-tag-for-katlux-toolkit-contradicting-readme-and-s.md) |
| `[TASK-188]` | `[ ] TODO` | `v0.5.0-opensource` | — | Update outdated CHANGELOG.md, SECURITY.md, and CONTRIBUTING.md documentation | [TASK-188](tasks/TASK-188-update-outdated-changelog-md-security-md-and-contributing-md-doc.md) |
| `[TASK-189]` | `[ ] TODO` | `post-opensource` | — | Expand zero-warnings test hook, keyboard navigation tests, and coverage audit script | [TASK-189](tasks/TASK-189-expand-zero-warnings-test-hook-keyboard-navigation-tests-and-cov.md) |
| `[TASK-190]` | `[ ] TODO` | `v0.5.0-opensource` | — | Fix Windows CRLF handling in .gitattributes and MCP manifest generator scripts | [TASK-190](tasks/TASK-190-fix-windows-crlf-handling-in-gitattributes-and-mcp-manifest-gene.md) |
| `[TASK-191]` | `[ ] TODO` | `post-opensource` | — | Fix BDD step weaknesses (self-comparisons, mock classes, chart assertions, audit script, BUG-087) | [TASK-191](tasks/TASK-191-fix-bdd-step-weaknesses-self-comparisons-mock-classes-chart-asse.md) |
| `[TASK-193]` | `[ ] TODO` | `post-opensource` | — | Address minor evaluation issues (e2e guards, lint warnings, prerender errors, archive links, bundle-report.html) | [TASK-193](tasks/TASK-193-address-minor-evaluation-issues-e2e-guards-lint-warnings-prerend.md) |
| `[TASK-199]` | `[ ] TODO` | `post-opensource` | — | Fix migration tool regenerating unbound envelopes | [TASK-199](tasks/TASK-199-fix-migration-tool-regenerating-unbound-envelopes.md) |
| `[TASK-207]` | `[ ] TODO` | `v0.5.0-opensource` | — | Remove useRuntimeConfig().public.dataEncryptionKey from three doc files | [TASK-207](tasks/TASK-207-remove-useruntimeconfig-public-dataencryptionkey-from-three-doc.md) |
| `[TASK-208]` | `[ ] TODO` | `v0.5.0-opensource` | `@katlux/providers`, `@katlux/toolkit` | Remove loadMore and hasMore from DataProviders, docs, and tests | [TASK-208](tasks/TASK-208-remove-loadmore-and-hasmore-from-dataproviders-docs-and-tests.md) |
| `[TASK-209]` | `[ ] TODO` | `v0.5.0-opensource` | `@katlux/block-charts`, `@katlux/block-ecommerce`, `@katlux/preset-modern`, `@katlux/preset-dark` | Move 124 orphaned package unit tests from src/ into tests/ | [TASK-209](tasks/TASK-209-move-124-orphaned-package-unit-tests-from-src-into-tests.md) |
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
