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
| `[BUG-130]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/toolkit` & `@katlux/preset-modern` | Surface useVirtualDataset window fetch errors in KDatatable, KDataIterator, and KTree presets | [BUG-130](tasks/BUG-130-surface-usevirtualdataset-window-fetch-errors-in-kdatatable-kdat.md) |
| `[BUG-131]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/toolkit` | Fix KDatePicker formatted string model losing format context in calendar highlight and input comparison | [BUG-131](tasks/BUG-131-fix-kdatepicker-formatted-string-model-losing-format-context-in.md) |
| `[BUG-132]` | `[ ] TODO` | `v0.5.0-alpha` | `@katlux/mcp-workflow` | Route active BUG and DEBT items into their own sections in todo/INDEX.md | [BUG-132](tasks/BUG-132-route-active-bug-and-debt-items-into-their-own-sections-in-todo.md) |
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
| `[TASK-231]` | `[ ] TODO` | `TBD` | — | Optional: Add Nitro GET-only caching and reduce cold-start CPU in showcase API handlers | [TASK-231](tasks/TASK-231-optional-add-nitro-get-only-caching-and-reduce-cold-start-cpu-in.md) |
| `[TASK-235]` | `[ ] TODO` | `TBD` | Test Runner | Enable parallel workers for Playwright E2E and BDD test suites | [TASK-235](tasks/TASK-235-enable-parallel-workers-for-playwright-e2e-and-bdd-test-suites.md) |
| `[TASK-239]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/providers` | Optimize client-side CSearchIndex indexing CPU time and memory footprint | [TASK-239](tasks/TASK-239-optimize-client-side-csearchindex-indexing-cpu-time-and-memory-f.md) |
| `[TASK-240]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/block-charts` | Expose fetchAll opt-out prop across all 6 chart components and support reactive fetchAll in useChartData | [TASK-240](tasks/TASK-240-expose-fetchall-opt-out-prop-across-all-6-chart-components-and-s.md) |
| `[TASK-241]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/block-charts` | Surface useChartData error state across all 6 chart components | [TASK-241](tasks/TASK-241-surface-usechartdata-error-state-across-all-6-chart-components.md) |
| `[TASK-242]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/toolkit` | Forward min/max bounds in KDatePicker and guard typed/preset dates against disabled bounds | [TASK-242](tasks/TASK-242-forward-min-max-bounds-in-kdatepicker-and-guard-typed-preset-dat.md) |
| `[TASK-243]` | `[ ] TODO` | `v0.5.0-alpha` | `@katlux/mcp-workflow` | Security: Gate workflow_task execution behind startup flag and set destructiveHint true | [TASK-243](tasks/TASK-243-security-gate-workflow-task-execution-behind-startup-flag-and-se.md) |
| `[TASK-244]` | `[ ] TODO` | `v0.5.0-alpha` | `@katlux/mcp-core` | Security: Defer workspace indexing off MCP server startup and guard remaining JSON parses | [TASK-244](tasks/TASK-244-security-defer-workspace-indexing-off-mcp-server-startup-and-gua.md) |
| `[TASK-245]` | `[ ] TODO` | `v0.5.0-alpha` | `@katlux/toolkit` | Pin companion MCP plugins in katlux-ai-init generated configs and align setup docs | [TASK-245](tasks/TASK-245-pin-companion-mcp-plugins-in-katlux-ai-init-generated-configs-an.md) |
| `[TASK-246]` | `[ ] TODO` | `v0.5.0-alpha` | Release Pipeline | Verify and apply legacy @katlux/mcp npm deprecation and align MCP package dist-tags | [TASK-246](tasks/TASK-246-verify-and-apply-legacy-katlux-mcp-npm-deprecation-and-align-mcp.md) |
| `[TASK-247]` | `[ ] TODO` | `v0.5.0-alpha` | `@katlux/mcp-core` | Security: Close git config [include] bypass for filter.* and gpg.* rejection in runGit | [TASK-247](tasks/TASK-247-security-close-git-config-include-bypass-for-filter-and-gpg-reje.md) |
| `[TASK-248]` | `[ ] TODO` | `v0.5.0-alpha` | Release Pipeline | Enforce coverage thresholds in release preflight (publish.mjs) | [TASK-248](tasks/TASK-248-enforce-coverage-thresholds-in-release-preflight-publish-mjs.md) |
| `[TASK-249]` | `[ ] TODO` | `v0.5.0-alpha` | `@katlux/showcase` | Fix static hardcoded passphrase and session token in /api/demoCryptoSession | [TASK-249](tasks/TASK-249-fix-static-hardcoded-passphrase-and-session-token-in-api-democry.md) |
| `[TASK-250]` | `[ ] TODO` | `TBD` | — | Umbrella: Track uncompleted issues from November 25th evaluation | [TASK-250](tasks/TASK-250-umbrella-track-uncompleted-issues-from-november-25th-evaluation.md) |
| `[TASK-250-01]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | Unify KDatatable and KDataIterator virtual dataset, selection, and pagination into headless logic layer | [TASK-250-01](tasks/TASK-250-01-unify-kdatatable-and-kdataiterator-virtual-dataset-selection-and.md) |
| `[TASK-251]` | `[ ] TODO` | `TBD` | `@katlux/mcp-workflow` | Add token-efficient git status and per-file commit diff to workflow MCP | [TASK-251](tasks/TASK-251-add-token-efficient-git-status-and-per-file-commit-diff-to-workf.md) |
| `[TASK-252]` | `[ ] TODO` | `TBD` | Repository-wide umbrella | Umbrella: Open-source readiness gate (everything to verify before going public) | [TASK-252](tasks/TASK-252-umbrella-open-source-readiness-gate-everything-to-verify-before.md) |
| `[TASK-252-01]` | `[ ] TODO` | `TBD` | Root markdown and community files | Open-source readiness: review all markdown docs and add community files | [TASK-252-01](tasks/TASK-252-01-open-source-readiness-review-all-markdown-docs-and-add-community.md) |
| `[TASK-252-02]` | `[ ] TODO` | `TBD` | Repository history and tracked files | Open-source readiness: secret, history and privacy scans and public-content decisions | [TASK-252-02](tasks/TASK-252-02-open-source-readiness-secret-history-and-privacy-scans-and-publi.md) |
| `[TASK-252-03]` | `[ ] TODO` | `TBD` | npm packages and GitHub repository settings | Open-source readiness: dependency, licence, npm and GitHub supply-chain checks | [TASK-252-03](tasks/TASK-252-03-open-source-readiness-dependency-licence-npm-and-github-supply-c.md) |
| `[TASK-252-04]` | `[ ] TODO` | `TBD` | `@katlux/mcp-workflow`, `@katlux/mcp-core`, showcase server | Open-source readiness: land or defer open security tasks and re-run security review | [TASK-252-04](tasks/TASK-252-04-open-source-readiness-land-or-defer-open-security-tasks-and-re-r.md) |
| `[TASK-252-05]` | `[ ] TODO` | `TBD` | `@katlux/providers` encryption and showcase docs | Open-source readiness: documented and tested encryption migration across Katlux versions | [TASK-252-05](tasks/TASK-252-05-open-source-readiness-documented-and-tested-encryption-migration.md) |
| `[TASK-252-06]` | `[ ] TODO` | `TBD` | Release pipeline and showcase site | Open-source readiness: clean-clone verification, release dry-run and launch sign-off | [TASK-252-06](tasks/TASK-252-06-open-source-readiness-clean-clone-verification-release-dry-run-a.md) |
| `[TASK-253]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/providers`, `@katlux/toolkit` | Umbrella: Parametric automatic offline sync, online reconciliation, and conflict resolution | [TASK-253](tasks/TASK-253-umbrella-parametric-automatic-offline-sync-online-reconciliation.md) |
| `[TASK-253-01]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/providers` | Add parametric auto-flush orchestrator and WebSocket reconnect reconciliation in RequestProvider/RequestQueue | [TASK-253-01](tasks/TASK-253-01-add-parametric-auto-flush-orchestrator-and-websocket-reconnect-r.md) |
| `[TASK-253-02]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/providers` | Implement two-way offline-first IndexedDB sync and parametric conflict resolution in DataProviders | [TASK-253-02](tasks/TASK-253-02-implement-two-way-offline-first-indexeddb-sync-and-parametric-co.md) |
| `[TASK-253-03]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/toolkit` | Expose useOfflineSync composable in @katlux/toolkit and sync docs, MCP, and skills | [TASK-253-03](tasks/TASK-253-03-expose-useofflinesync-composable-in-katlux-toolkit-and-sync-docs.md) |
| `[TASK-254]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/toolkit`, `@katlux/providers` | Umbrella: Make Katlux suitable for Progressive Web Apps (PWAs) | [TASK-254](tasks/TASK-254-umbrella-make-katlux-suitable-for-progressive-web-apps-pwas.md) |
| `[TASK-254-01]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/toolkit` | Add SSR-safe PWA lifecycle composables, offline UI resilience, and Nuxt PWA/Workbox guide in @katlux/toolkit | [TASK-254-01](tasks/TASK-254-01-add-ssr-safe-pwa-lifecycle-composables-offline-ui-resilience-and.md) |
| `[TASK-254-02]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/providers` | Add PWA persistent storage, quota resilience, and cold-start E2EE cache handling in CacheProvider | [TASK-254-02](tasks/TASK-254-02-add-pwa-persistent-storage-quota-resilience-and-cold-start-e2ee.md) |
| `[TASK-254-03]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/providers` | Add Service Worker Background Sync bridge and multi-tab queue sync in RequestQueue | [TASK-254-03](tasks/TASK-254-03-add-service-worker-background-sync-bridge-and-multi-tab-queue-sy.md) |
| `[TASK-255]` | `[ ] TODO` | `post-opensource` | `@katlux/mcp-workflow` | Research: Pluggable issue tracker gateway and custom company API plugins in workflow MCP | [TASK-255](tasks/TASK-255-research-plugin-adapter-system-for-external-issue-trackers-and-3.md) |
| `[TASK-256]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/mcp-core` | Prohibit node_modules file reads across MCP path confinement and validation | [TASK-256](tasks/TASK-256-prohibit-node-modules-file-reads-across-mcp-path-confinement-and.md) |
| `[TASK-257]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/toolkit` | Enforce node_modules prohibition in workspace agent rules and katlux-ai-init scaffolds | [TASK-257](tasks/TASK-257-enforce-node-modules-prohibition-in-workspace-agent-rules-and-ka.md) |
| `[TASK-258]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/mcp-core` | Add live watcher dirty-flag invalidation and incremental graph sync in @katlux/mcp-core | [TASK-258](tasks/TASK-258-add-live-watcher-dirty-flag-invalidation-and-incremental-graph-s.md) |
| `[TASK-259]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/mcp-core` | Resolve workspace import aliases, auto-imported utils, and function call sites in @katlux/mcp-core | [TASK-259](tasks/TASK-259-resolve-workspace-import-aliases-auto-imported-utils-and-functio.md) |
| `[TASK-260]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/mcp-core` | Index client HTTP API callers and server route contracts in @katlux/mcp-core | [TASK-260](tasks/TASK-260-index-client-http-api-callers-and-server-route-contracts-in-katl.md) |
| `[TASK-261]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/mcp-core` | Add SQL migration timeline ordering and schema drift detection in @katlux/mcp-core | [TASK-261](tasks/TASK-261-add-sql-migration-timeline-ordering-and-schema-drift-detection-i.md) |
| `[TASK-262]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/mcp-core` | Index CSS/SCSS class selectors, token consumption, and style usage edges in @katlux/mcp-core | [TASK-262](tasks/TASK-262-index-css-scss-class-selectors-token-consumption-and-style-usage.md) |
| `[TASK-263]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/mcp-core` | Add package.json dependency usage, script manifest, and circular import analysis in @katlux/mcp-core | [TASK-263](tasks/TASK-263-add-package-json-dependency-usage-script-manifest-and-circular-i.md) |
| `[TASK-264]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/mcp-core` | Add RAM-indexed workspace file and text lookup scope to katlux_inspect_project | [TASK-264](tasks/TASK-264-add-ram-indexed-workspace-file-and-text-lookup-scope-to-katlux-i.md) |
| `[TASK-265]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/mcp-helper` | Add Katlux composables, helper utilities, and missing provider classes to katlux_query | [TASK-265](tasks/TASK-265-add-katlux-composables-helper-utilities-and-missing-provider-cla.md) |
| `[TASK-266]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/mcp-helper` | Expose preset architecture, override contracts, and project initialization guides in katlux_query | [TASK-266](tasks/TASK-266-expose-preset-architecture-override-contracts-and-project-initia.md) |
| `[TASK-267]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/mcp-helper` | Add code migration and encrypted data migration domains to @katlux/mcp-helper | [TASK-267](tasks/TASK-267-add-code-migration-and-encrypted-data-migration-domains-to-katlu.md) |
| `[TASK-268]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/mcp-helper` | Reduce AI reasoning tokens with decision-complete katlux_query responses and auto-fix lint hints | [TASK-268](tasks/TASK-268-reduce-ai-reasoning-tokens-with-decision-complete-katlux-query-r.md) |
| `[TASK-269]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/toolkit` | Add VS Code local AI rules and compact Katlux cheat card to katlux-ai-init | [TASK-269](tasks/TASK-269-add-vs-code-local-ai-rules-and-compact-katlux-cheat-card-to-katl.md) |
| `[TASK-270]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/mcp-core` | Add KATLUX_MCP_MODE=local flat tool schemas for local small-context AI models | [TASK-270](tasks/TASK-270-add-katlux-mcp-mode-local-flat-tool-schemas-for-local-small-cont.md) |
| `[TASK-271]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/toolkit` | Add reasoning-token breakdown and With-vs-Without Katlux benchmark comparison to ai:tokens | [TASK-271](tasks/TASK-271-add-reasoning-token-breakdown-and-with-vs-without-katlux-benchma.md) |
| `[TASK-272]` | `[~] IN PROGRESS` | `v0.6.0-alpha` | `@katlux/showcase` | Replace hardcoded 90% token-efficiency percentages with general token savings wording in docs | [TASK-272](tasks/TASK-272-replace-hardcoded-90-token-efficiency-percentages-with-general-t.md) |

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
