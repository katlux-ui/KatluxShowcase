# Katlux Task & Engineering Index

> **AI Agent Notice**: This file is the single master registry. Do **not** read archive directories or past milestone files unless specifically asked. To work on an item, read **only** its linked atomic task spec file in `todo/tasks/`.

---

## 1. Feature Backlog (🛑 FROZEN — Stabilization & Defect Burn-Down Period)

> **STRICT FEATURE FREEZE IN EFFECT**: All new feature development is paused. No new components, presets, or architecture expansions will be merged until all active bugs (`BUG-063` through `BUG-084`) and technical debts (`DEBT-020`, `DEBT-034`, `DEBT-036`–`DEBT-043`) are resolved, verified, and hardened.

| ID | Status | Target Milestone | Component / Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `[TASK-006]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers`, `@katlux/toolkit` | WebSocket / SSE Real-time Reactive Provider & Tag Broadcast Architecture | [TASK-006](tasks/TASK-006-websocket-sse-reactive-provider.md) |
| `[TASK-008]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/presets`, `@katlux/showcase` | Preset Visual Playground & Live Token Export | [TASK-008](tasks/TASK-008-preset-visual-playground.md) |
| `[TASK-009]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit` | KDrawer Sliding Overlay Panel Component | [TASK-009](tasks/TASK-009-kdrawer-sliding-overlay-panel.md) |
| `[TASK-010]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit` | KColorPicker Component (Native Browser Wrapper & Swatches) | [TASK-010](tasks/TASK-010-kcolorpicker-component.md) |
| `[TASK-011]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/presets` | Investigation: Standalone Vue 3 Support Without Nuxt (CSR-Only, No SSR) | [TASK-011](tasks/TASK-011-standalone-vue3-support.md) |
| `[TASK-013]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` | Server-Side Distributed Cache Integrations (Redis, Key-Value DB, Nitro Unstorage) | [TASK-013](tasks/TASK-013-distributed-cache-integrations.md) |
| `[TASK-020]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Built-in Interactive Column Sorting UI (Single & Multi-Sort with Baseline State) | [TASK-020](tasks/TASK-020-datatable-column-sorting-ui.md) |
| `[TASK-021]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Responsive Card / Stacked Layout Mode | [TASK-021](tasks/TASK-021-datatable-mobile-card-layout.md) |
| `[TASK-022]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Master-Detail & Expandable Row Details Mode | [TASK-022](tasks/TASK-022-datatable-expandable-row-details.md) |
| `[DEBT-047]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/toolkit` (`packages/katlux-toolkit/**`), `@katlux/providers` (`packages/katlux-providers/**`), `@katlux/preset-modern` (`packages/katlux-preset-modern/**`), `@katlux/block-ecommerce` (`packages/katlux-block-ecommerce/**`), `apps/showcase/**` | Resolve Nuxt, Vite, and Vue SFC Production Build Warnings Across Toolkit, Providers, and Showcase | [DEBT-047](tasks/DEBT-047-resolve-nuxt-vite-and-vue-sfc-production-build-warnings-across-t.md) |
| `[DEBT-048]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` (`packages/katlux-providers/services/**`), `@katlux/toolkit` | Increase Unit Test Branch Coverage to Meet 80% Global Threshold | [DEBT-048](tasks/DEBT-048-increase-unit-test-branch-coverage-to-meet-80-global-threshold.md) |
| `[DEBT-049]` | `[ ] TODO` | `v0.4.0-alpha` | `tests/bdd` | BDD Steps: Remaining Weak Then-Assertions (Visibility-Only, Unused Parameters, toBeAttached) After DEBT-020/034 Restoration | [DEBT-049](tasks/DEBT-049-bdd-steps-remaining-weak-then-assertions-visibility-only-unused.md) |
| `[DEBT-050]` | `[ ] TODO` | `v0.4.0-alpha` | `.agents/rules/rules.md`, `scripts/ai-check.mjs`, `tsconfig.json`, `package.json` | Harden Agent Verification Gates, Strict Typecheck Coverage, and Lint/Test CI Parity in rules.md and ai-check.mjs | [DEBT-050](tasks/DEBT-050-harden-agent-verification-gates-strict-typecheck-coverage-and-li.md) |
| `[DEBT-051]` | `[ ] TODO` | `v0.4.0-alpha` | `tests/toolkit/**`, `tests/setup.ts`, `scripts/audit-test-coverage.mjs` | Fulfill DEBT-030 Unmet Component Unit Test Criteria: Enforce Zero Console Warnings, Expand Keyboard Navigation Specs & Gate audit-test-coverage.mjs on V8 Metrics | [DEBT-051](tasks/DEBT-051-fulfill-debt-030-unmet-component-unit-test-criteria-enforce-zero.md) |
| `[DEBT-052]` | `[ ] TODO` | `v0.4.0-alpha` | `.github/workflows/ci.yml`, `tests/e2e/**`, `tests/bdd/steps/**`, `todo/tasks/**` | CI Action SHA Pinning, Expanded Interactive E2E & A11y Route Coverage, and Workflow/BDD Doctor Cleanup | [DEBT-052](tasks/DEBT-052-ci-action-sha-pinning-expanded-interactive-e2e-a11y-route-covera.md) |
| `[DEBT-053]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` | Eliminate EncryptionProvider Duplication & Overengineering (Unified Envelope Pipeline & Option Forwarding) | [DEBT-053](tasks/DEBT-053-eliminate-encryptionprovider-duplication-overengineering-unified.md) |
| `[TASK-064]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/toolkit`, `@katlux/providers` | Service-Agnostic Map Component (`<KMap>`) & Provider Architecture (`AMapProvider`) | [TASK-064](tasks/TASK-064-agnostic-map-component-and-provider-architecture.md) |
| `[TASK-065]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/toolkit` | Universal Video Player Component (`<KVideo>`) & Streaming Architecture | [TASK-065](tasks/TASK-065-kvideo-component-and-streaming-architecture.md) |
| `[TASK-066]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/toolkit`, `@katlux/providers` | WebRTC Real-Time Media Composable (`useWebRTC`) & Zero-Trust E2EE Stream Encryption | [TASK-066](tasks/TASK-066-webrtc-composable-and-e2ee-stream-encryption.md) |
| `[TASK-067]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/presets`, `apps/showcase` | New Presets Suite: Glassmorphic, Old-School, and Flat | [TASK-067](tasks/TASK-067-new-presets-glassmorphic-old-school-flat.md) |
| `[TASK-068]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `apps/showcase` | KIcon Multi-Color Brand Icons & Dynamic Component Support | [TASK-068](tasks/TASK-068-kicon-brand-icons-and-component-support.md) |
| `[TASK-069]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit` | KGantt Mouse Drag-to-Pan (Move Timeline by Mouse Drag When Zoomed) | [TASK-069](tasks/TASK-069-kgantt-mouse-drag-to-pan-timeline.md) |
| `[TASK-070]` | `[ ] TODO` | `v0.3.0-alpha` | `apps/showcase` | Add Script Setup Sections to Component Examples Across Showcase Docs | [TASK-070](tasks/TASK-070-showcase-docs-add-script-sections-to-examples.md) |
| `[TASK-076]` | `PAUSED (Feature Freeze)` | `v0.4.0-alpha` | `apps/showcase` | Add Interactive Playground Examples to `/home/getting-started` | [TASK-076](tasks/TASK-076-getting-started-interactive-playground-examples.md) |
| `[TASK-078]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/mcp-core` | Static Pinia Store Analyzer & Reactive Variable-to-Component Flow Indexing in `@katlux/mcp-core` | [TASK-078](tasks/TASK-078-static-pinia-store-analyzer-reactive-variable-to-component-flow-.md) |
| `[TASK-079]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` | Comprehensive Encryption Architecture Audit: Bugs, Leaks, Architecture & Performance | [TASK-079](tasks/TASK-079-comprehensive-encryption-architecture-audit-bugs-leaks-architect.md) |
| `[TASK-080]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` | Optimize DataProvider Filter Evaluation, Batch Ingestion Complexity, Cache Eviction & Encrypted Sort Performance for Large Datasets | [TASK-080](tasks/TASK-080-optimize-dataprovider-filter-evaluation-performance-for-large-da.md) |
| `[TASK-081]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` (`packages/katlux-providers/**`), `@katlux/mcp-core` (`packages/katlux-mcp-core/**`), `.agents/skills/katlux-providers/**`, `apps/showcase/**` | Client-Side DataProvider Pre-Sorted Indexes, Web Worker Sorting, and Cache Synchronization | [TASK-081](tasks/TASK-081-client-side-dataprovider-pre-sorted-indexes-web-worker-sorting-a.md) |
| `[TASK-083]` | `[x] CLOSED` | `v0.4.0-alpha` | `@katlux/mcp-core`, `@katlux/mcp-helper`, `.agents/rules/rules.md`, `AGENTS.md` | Optimize MCP Slice Precision (`includeCode` & `limit`) and Enforce Token-Efficient Agent Rules | [TASK-083](tasks/TASK-083-optimize-mcp-slice-precision-includecode-limit-and-enforce-token.md) |
| `[TASK-084]` | `[~] IN PROGRESS` | `v0.4.0-alpha` | @katlux/providers | Implement fetchAll() on Server Tree Data Providers | [TASK-084](tasks/TASK-084-implement-fetchall-on-server-tree-data-providers.md) |
| `[TASK-085]` | `[x] CLOSED` | `v0.4.0-alpha` | @katlux/block-charts | Default fetchAll to true for Server Providers in useChartData | [TASK-085](tasks/TASK-085-default-fetchall-to-true-for-server-providers-in-usechartdata.md) |
| `[TASK-086]` | `[x] CLOSED` | `v0.4.0-alpha` | @katlux/providers | SSR Hydration Omits populateCache in API Client Data Providers | [TASK-086](tasks/TASK-086-ssr-hydration-omits-populatecache-in-api-client-data-providers.md) |
| `[TASK-087]` | `[x] CLOSED` | `v0.4.0-alpha` | @katlux/providers | CTreeClientDataProvider _executeLoadPageData Skips _decryptedNodeMap and _filteredNodesCache Invalidation | [TASK-087](tasks/TASK-087-ctreeclientdataprovider-executeloadpagedata-skips-decryptednodem.md) |
| `[TASK-088]` | `[x] CLOSED` | `v0.4.0-alpha` | @katlux/providers | CSearchIndex Returns Raw Encrypted Envelopes and hasUnindexedEncryptedFilter Misses Unindexed Queries | [TASK-088](tasks/TASK-088-csearchindex-returns-raw-encrypted-envelopes-and-hasunindexedenc.md) |
| `[TASK-089]` | `[ ] TODO` | `v0.4.0-alpha` | @katlux/providers | Active filter & root pagination overwrite rowCount and stop on-demand/tree batch loading | [TASK-089](tasks/TASK-089-active-filter-root-pagination-overwrite-rowcount-and-stop-on-dem.md) |
| `[TASK-090]` | `[ ] TODO` | `v0.4.0-alpha` | @katlux/providers | Stale responses mutate CAPITreeClientDataProvider and CAPIFlatClientDataProvider.setData() | [TASK-090](tasks/TASK-090-stale-responses-mutate-capitreeclientdataprovider-and-capiflatcl.md) |
| `[BUG-093]` | `[x] CLOSED` | `v0.4.0-alpha` | `@katlux/providers` | Range Bucket Resolver Soundness, Sensitive-Field Leakage Policy, Trigram Keyring Guard & Searchable Encryption Docs Sync | [BUG-093](tasks/BUG-093-range-bucket-resolver-without-knownbuckets-silent-truncation-win.md) |
| `[BUG-094]` | `[x] CLOSED` | `v0.4.0-alpha` | `@katlux/providers` | Blind-Index Token Write↔Query Parity: Migration Tool Defaults, Trigram `kid` Framing, Versioned Tokens & Token Scheme Versioning | [BUG-094](tasks/BUG-094-blind-index-token-write-query-parity-migration-tool-defaults-tri.md) |
| `[BUG-096]` | `[x] CLOSED` | `v0.4.0-alpha` | `@katlux/providers` | Strict Mode KDF, Plaintext Detection & Option Forwarding Gaps Across Providers, Factory, RequestProvider & DataProvider | [BUG-096](tasks/BUG-096-strict-mode-kdf-plaintext-detection-option-forwarding-gaps-acros.md) |
| `[BUG-097]` | `[x] CLOSED` | `v0.4.0-alpha` | `@katlux/providers` | Cryptographic Provider Hardening: RSA/ECDH Keyring & Factory Wiring, CBC kdf:none Guard, Non-Strict AAD Enforcement & SyntaxError Plaintext Leak | [BUG-097](tasks/BUG-097-cryptographic-provider-hardening-rsa-ecdh-keyring-factory-wiring.md) |
| `[BUG-098]` | `[x] CLOSED` | `v0.4.0-alpha` | `@katlux/providers` | Hash Raw-Key Map Keys and Add Bounded LRU Eviction to Key Caches | [BUG-098](tasks/BUG-098-key-management-migration-pinning-hardening-unbounded-raw-key-map.md) |
| `[BUG-100]` | `[x] CLOSED` | `v0.4.0-alpha` | `@katlux/providers` (`packages/katlux-providers/services/DataProvider/**`), `@katlux/block-charts` | Flat Server Provider fetchAll() Overwritten by In-Flight/Subsequent Page Loads | [BUG-100](tasks/BUG-100-server-provider-fetchall-overwritten-by-in-flight-subsequent-pag.md) |
| `[BUG-101]` | `[x] CLOSED` | `v0.4.0-alpha` | `@katlux/providers` | API Client Provider decryptedCache Poisoned with Ciphertext by isDataEncrypted Array Check, Evaluating Ciphertext on Unvisited Rows | [BUG-101](tasks/BUG-101-api-client-provider-decryptedcache-poisoned-with-ciphertext-by-i.md) |
| `[BUG-102]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` | Optimistic mutations corrupt on-demand sparse buffer length & double-count rowCount | [BUG-102](tasks/BUG-102-optimistic-mutations-corrupt-on-demand-sparse-buffer-length-doub.md) |
| `[BUG-104]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` | Server Providers Leak Plaintext Encrypted Filters When filter.active Is Omitted, in Default Non-Strict Mode, or With Combined RangeBuckets+HmacKey | [BUG-104](tasks/BUG-104-server-providers-leak-plaintext-encrypted-filters-when-filter-ac.md) |
| `[BUG-105]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` | Turn loadMore() Into an Alias for nextPage(), Remove pageData Accumulation, and Fix Reactive Provider-Swap Invalidation in useVirtualDataset | [BUG-105](tasks/BUG-105-hasmore-loadmore-replace-page-or-slice-wrong-rows-in-client-tree.md) |
| `[BUG-107]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` (`packages/katlux-providers/**`), `@katlux/toolkit` (`packages/katlux-toolkit/**`), `@katlux/block-ecommerce` | SSR Contextless Requests Drop Cookies Across Await Boundaries, IDataProviderState Missing selectedRows/selectAll, KProductList Missing page-change Emit & Non-Reactive locale Property | [BUG-107](tasks/BUG-107-ssr-contextless-requests-drop-cookies-across-await-boundaries-id.md) |
| `[BUG-108]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/toolkit` | KDatePicker & KCalendar Range Mode: Half-Finished Range Leaves Dangling Start & Emits Premature [Date, null] | [BUG-108](tasks/BUG-108-kdatepicker-kcalendar-range-mode-half-finished-range-leaves-dang.md) |
| `[BUG-109]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/toolkit` | Component Logic Composables Capture props.dataProvider at Setup Instead of Reacting to Provider Swaps | [BUG-109](tasks/BUG-109-component-logic-composables-capture-props-dataprovider-at-setup.md) |
| `[BUG-110]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/toolkit` | Dataset-Scoped Bulk Actions Receive Empty Array and Log Spurious Warning on Every Legitimate Operation | [BUG-110](tasks/BUG-110-dataset-scoped-bulk-actions-receive-empty-array-and-log-spurious.md) |
| `[BUG-111]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/toolkit` | KLayout Default scrollMode Still Locked to Container, Residual Function itemHeight Gaps & Missing KCombobox change Alias | [BUG-111](tasks/BUG-111-klayout-default-scrollmode-still-locked-to-container-residual-fu.md) |
| `[BUG-112]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/mcp-core` (`packages/katlux-mcp-core/**`), `@katlux/mcp-helper` (`packages/katlux-mcp-helper/**`), `@katlux/mcp-workflow` | Katlux MCP Security & Confinement Hardening: Remove tmpdir() Workspace Bypass, Confine validate_code Relative Imports, Eliminate JSDoc ReDoS, Expand Secret Denylist/Redaction & Tag Untrusted Outputs | [BUG-112](tasks/BUG-112-katlux-mcp-security-confinement-hardening-remove-tmpdir-workspac.md) |
| `[BUG-113]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/mcp-helper` | Katlux MCP Scaffold-to-Validator Round-Trip Compliance: Fix Inverted KButton :loading Rule, Multi-Line Pug Prop Linting, Broken Scaffold Props/Inline Styles & Add Full Scaffold Validation Tests | [BUG-113](tasks/BUG-113-katlux-mcp-scaffold-to-validator-round-trip-compliance-fix-inver.md) |
| `[BUG-114]` | `[ ] TODO` | `v0.4.0-alpha` | `publish.mjs`, `scripts/publish/**`, `README.md`, `packages/katlux-mcp-workflow/README.md` | Release Pipeline Hardening: Fix @katlux/mcp-core Topological Order, Direct-Publish Prebuild Guard, Publish-Flow latest Protection & README MCP Sync | [BUG-114](tasks/BUG-114-release-pipeline-hardening-fix-katlux-mcp-core-topological-order.md) |
| `[BUG-115]` | `[ ] TODO` | `v0.4.0-alpha` | `apps/showcase/config/demoCrypto.ts`, `apps/showcase/composables/useDemoCrypto.ts`, `apps/showcase/server/api/encryptedDataList.get.ts`, `apps/showcase/pages/components/datatable.vue` | Eliminate Static Demo Passphrases from Client Bundles and Isolate Server Demo Keys to Nitro Server Utils | [BUG-115](tasks/BUG-115-eliminate-static-demo-passphrases-from-client-bundles-and-isolat.md) |
| `[BUG-116]` | `[x] CLOSED` | `v0.4.0-alpha` | `@katlux/providers` | Raise Default PBKDF2 Iterations to 600k and Enforce KDF Ceiling in CKeyManager | [BUG-116](tasks/BUG-116-raise-default-pbkdf2-iterations-to-600k-and-enforce-kdf-ceiling.md) |
| `[BUG-117]` | `[x] CLOSED` | `v0.4.0-alpha` | `@katlux/providers` | Verify Forged targetKid Envelopes by Default in reencryptDataset / reencryptBatch | [BUG-117](tasks/BUG-117-verify-forged-targetkid-envelopes-by-default-in-reencryptdataset.md) |
| `[BUG-118]` | `[x] CLOSED` | `v0.4.0-alpha` | `@katlux/providers` | Default extractable to false on Asymmetric and Signing Key Generation Helpers | [BUG-118](tasks/BUG-118-default-extractable-to-false-on-asymmetric-and-signing-key-gener.md) |
| `[BUG-119]` | `[x] CLOSED` | `v0.4.0-alpha` | `@katlux/providers` | Wire Key Pinning (TOFU) and Sender Signature Verification into Encryption and Provider Flows | [BUG-119](tasks/BUG-119-wire-key-pinning-tofu-and-sender-signature-verification-into-enc.md) |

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
