# Katlux Task & Engineering Index

> **AI Agent Notice**: This file is the single master registry. Do **not** read archive directories or past milestone files unless specifically asked. To work on an item, read **only** its linked atomic task spec file in `todo/tasks/`.

---

## 1. Feature Backlog (🛑 FROZEN — Stabilization & Defect Burn-Down Period)

> **STRICT FEATURE FREEZE IN EFFECT**: All new feature development is paused. No new components, presets, or architecture expansions will be merged until all active bugs (`BUG-063` through `BUG-084`) and technical debts (`DEBT-020`, `DEBT-034`, `DEBT-036`–`DEBT-043`) are resolved, verified, and hardened.

| ID | Status | Target Milestone | Component / Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `[TASK-020]` | `PAUSED (Feature Freeze)` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Column Sorting UI (`allowSortButtons`) | [TASK-020](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-020-datatable-column-sorting-ui.md) |
| `[TASK-021]` | `PAUSED (Feature Freeze)` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Responsive Card Mode | [TASK-021](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-021-datatable-mobile-card-layout.md) |
| `[TASK-022]` | `PAUSED (Feature Freeze)` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Master-Detail & Expandable Rows | [TASK-022](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-022-datatable-expandable-row-details.md) |
| `[TASK-008]` | `PAUSED (Feature Freeze)` | `v0.3.0-alpha` | `@katlux/presets`, `@katlux/showcase` | Preset Visual Playground & Live Token Export | [TASK-008](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-008-preset-visual-playground.md) |
| `[TASK-009]` | `PAUSED (Feature Freeze)` | `v0.3.0-alpha` | `@katlux/toolkit` | KDrawer Sliding Overlay Panel Component | [TASK-009](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-009-kdrawer-sliding-overlay-panel.md) |
| `[TASK-010]` | `PAUSED (Feature Freeze)` | `v0.3.0-alpha` | `@katlux/toolkit` | KColorPicker Component (Native Browser Wrapper & Swatches) | [TASK-010](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-010-kcolorpicker-component.md) |
| `[TASK-011]` | `PAUSED (Feature Freeze)` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/presets` | Investigation: Standalone Vue 3 Support (No Nuxt) | [TASK-011](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-011-standalone-vue3-support.md) |
| `[TASK-006]` | `PAUSED (Feature Freeze)` | `v0.4.0-alpha` | `@katlux/providers`, `@katlux/toolkit` | WebSocket / SSE Real-time Reactive Provider & Tag Broadcast | [TASK-006](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-006-websocket-sse-reactive-provider.md) |
| `[TASK-013]` | `PAUSED (Feature Freeze)` | `v0.4.0-alpha` | `@katlux/providers` | Server-Side Distributed Cache Integrations | [TASK-013](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-013-distributed-cache-integrations.md) |
| `[TASK-064]` | `PAUSED (Feature Freeze)` | `v0.4.0-alpha` | `@katlux/toolkit`, `@katlux/providers` | Service-Agnostic Map Component (`<KMap>`) & Provider Architecture | [TASK-064](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-064-agnostic-map-component-and-provider-architecture.md) |
| `[TASK-065]` | `PAUSED (Feature Freeze)` | `v0.4.0-alpha` | `@katlux/toolkit` | Universal Video Player Component (`<KVideo>`) & Streaming Architecture | [TASK-065](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-065-kvideo-component-and-streaming-architecture.md) |
| `[TASK-066]` | `PAUSED (Feature Freeze)` | `v0.4.0-alpha` | `@katlux/toolkit`, `@katlux/providers` | WebRTC Real-Time Media Composable (`useWebRTC`) & Zero-Trust E2EE Stream Encryption | [TASK-066](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-066-webrtc-composable-and-e2ee-stream-encryption.md) |
| `[TASK-067]` | `PAUSED (Feature Freeze)` | `v0.4.0-alpha` | `@katlux/presets`, `apps/showcase` | New Presets Suite: Glassmorphic, Old-School, and Flat | [TASK-067](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-067-new-presets-glassmorphic-old-school-flat.md) |
| `[TASK-068]` | `PAUSED (Feature Freeze)` | `v0.3.0-alpha` | `@katlux/toolkit`, `apps/showcase` | KIcon Multi-Color Brand Icons & Dynamic Component Support | [TASK-068](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-068-kicon-brand-icons-and-component-support.md) |
| `[TASK-069]` | `PAUSED (Feature Freeze)` | `v0.3.0-alpha` | `@katlux/toolkit` | KGantt Mouse Drag-to-Pan (Move Timeline by Mouse Drag When Zoomed) | [TASK-069](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-069-kgantt-mouse-drag-to-pan-timeline.md) |
| `[TASK-070]` | `[ ] TODO` | `v0.3.0-alpha` | `apps/showcase` | Showcase Docs: Add Script Setup Sections and Variable References to Component Examples | [TASK-070](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-070-showcase-docs-add-script-sections-to-examples.md) |
| `[TASK-071]` | `PAUSED (Feature Freeze)` | `v0.4.0-alpha` | `@katlux/mcp` | MCP Semantic Git Diff & Change-Impact Indexing (`scope: 'diff'`, lazy + memoized git layers, hardened git runner) | [TASK-071](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-071-mcp-semantic-git-diff-and-change-impact-indexing.md) |
| `[TASK-072]` | `PAUSED (Feature Freeze)` | `v0.4.0-alpha` | `@katlux/dev-mcp`, `@katlux/mcp`, `apps/showcase` | Published `@katlux/dev-mcp` Package (KatluxShowcase AI Workflow Engine) & Installation Docs Update (`install.vue`) | [TASK-072](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-072-mcp-consumer-agnostic-core-and-internal-showcase-mcp-split.md) |
| `[TASK-073]` | `PAUSED (Feature Freeze)` | `v0.4.0-alpha` | `@katlux/mcp` | MCP Test Suite Indexing (`scope: 'tests'`), Test↔Source Graph & Failure Localization | [TASK-073](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-073-mcp-test-suite-indexing-and-failure-localization.md) |
| `[TASK-074]` | `PAUSED (Feature Freeze)` | `v0.4.0-alpha` | `@katlux/mcp` | MCP Vue `<script setup>` Reactive Ranges (`computed`/`watch`), Nuxt Auto-Import & `provide`/`inject` Graph, and i18n Key Indexing | [TASK-074](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-074-mcp-vue-reactive-ranges-auto-imports-and-i18n-indexing.md) |

---

## 2. Active Bugs & Defects

| ID | Priority | Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- |
| `[BUG-064]` | `P1` | `@katlux/providers`, `@katlux/toolkit` | Concurrent On-Demand Batch Loading (`batchLoad: 'onDemand'`) Corrupts and Overwrites `allData` due to Single `_currentOnDemandBatch` Field | [BUG-064](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-064-concurrent-ondemand-batch-loading-corrupts-alldata.md) |
| `[BUG-065]` | `P1` | `@katlux/providers` | `AEncryptedClientProvider` Decrypted Row Cache (`_decryptedCache`) Never Invalidated on `update()`, `delete()`, `refresh()`, `setEncryption()`, or `allData` Replacement | [BUG-065](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-065-decrypted-row-cache-missing-invalidation-on-mutation-and-refresh.md) |
| `[BUG-078]` `[x] CLOSED` | `P0` | `root (release tooling)` | Release Pipeline (`publish.mjs`): Pre-Build Publishes Stale `dist/module.json` Version & Skipped Packages Publish Broken Dependencies | [BUG-078](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-078-publish-stale-dist-version-and-skipped-package-dependency-breakage.md) |
| `[BUG-079]` | `P0` | `apps/showcase` | Showcase Demo Secrets: Public RuntimeConfig HTML Payload Exposure, SSR Ephemeral Key Hydration Mismatch, and Static Passphrase Anti-Patterns | `[x] CLOSED` ([BUG-079](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-079-showcase-public-runtimeconfig-secrets-and-ssr-hydration-mismatch.md)) |
| `[BUG-080]` `[x] CLOSED` | `P0` | `@katlux/providers` | Migration Tool (`reencryptDataset`): `buildAadString` Primary Key Blindness (Only `id`/`_id`) & Default Abort on First Decryption Error | [BUG-080](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-080-migration-build-aad-key-blindness-and-default-abort-on-error.md) |
| `[BUG-081]` `[x] CLOSED` | `P0` | `@katlux/providers` | Core Cryptography: Insecure Default Key Extractability (`extractable: true`) & Unchecked `kdf: 'none'` Unsalted Passphrase Encryption | [BUG-081](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-081-core-crypto-extractable-defaults-and-kdf-none-bypass.md) |
| `[BUG-082]` `[x] CLOSED` | `P0` | `@katlux/providers` | Server Data Providers: Missing Client Post-Decryption Verification for Trigram Candidate Filters (False Positive Leakage) | [BUG-082](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-082-server-providers-missing-trigram-candidate-post-verification.md) |
| `[BUG-083]` `[x] CLOSED` | `P0` | `@katlux/toolkit` | `useVirtualDataset`: Stale Row Cache on `setData()` with Unkeyed Generation (`deliveredRowsCache` Missing Version Key) | [BUG-083](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-083-virtual-dataset-delivered-cache-version-key-stale-setdata.md) |
| `[BUG-084]` `[x] CLOSED` | `P0` | `@katlux/toolkit`, `@katlux/preset-modern` | UI Component Overlay & Visibility Defects: Unclosing Dropdowns (`KCombobox`), Stuck Context Menus (`KContextMenu`), and Leaked Inactive Tab Content | [BUG-084](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-084-ui-component-overlay-and-tab-visibility-defects.md) |
| `[BUG-085]` | `P2` | `@katlux/toolkit`, `@katlux/preset-modern`, `apps/showcase` | `KLoader` Missing Status Label Support & `"Fetching records..."` Demo on `/components/loader` | [BUG-085](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-085-kloader-missing-label-prop-and-fetching-records-demo.md) |
| `[BUG-086]` | `P2` | `@katlux/toolkit`, `@katlux/preset-modern`, `apps/showcase` | `KDataIterator` Showcase Missing Grid View / 3-Column Layout Toggle on `/components/dataIterator` | [BUG-086](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-086-kdataiterator-missing-grid-layout-column-toggle.md) |
| `[BUG-087]` | `P2` | `apps/showcase` | `/home/getting-started` Missing Interactive Sample Textbox & Reset Playground Demo | [BUG-087](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-087-getting-started-missing-interactive-textbox-reset-demo.md) |
| `[BUG-088]` | `P2` | `@katlux/toolkit`, `apps/showcase` | Validation Showcase Async Username Demo Missing Inline Input Loader & Expected Conflict Message | [BUG-088](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-088-ktextbox-validation-missing-inline-async-loader-and-conflict-text.md) |

---

## 3. Active Technical Debt

| ID | Priority | Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- |
| `[DEBT-020]` `[x] CLOSED` | `P2` | `tests/bdd` | BDD Test Suite Cosmetic Assertions: Replace Shallow `page.locator('body').toBeVisible()` & No-Op `Then` Steps with Component Verifications | [DEBT-020](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-020-bdd-test-suite-cosmetic-assertions.md) |
| `[DEBT-034]` | `P2` | `tests/bdd`, `.github/workflows/ci.yml` | BDD Step Definitions Silent No-Op `When` Guards, Parameterized `Then` Checks, and CI BDD Step Restoration | [DEBT-034](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-034-bdd-step-definitions-silent-when-guards-and-fallback-locators.md) |
| `[DEBT-036]` | `P2` | `@katlux/providers` | Cryptographic & Search Hardening: PBKDF2 DoS Defense, OWASP Iteration Limits, AAD Canonicalization & Date/Bucket Precision | [DEBT-036](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-036-crypto-and-search-hardening-pbkdf2-aad-and-date-precision.md) |
| `[DEBT-037]` | `P2` | `@katlux/providers`, `@katlux/toolkit` | Data Providers & Toolkit Architecture: Selection State Modernization, SSR Cookie Passthrough, and Locale-Aware Sorting | [DEBT-037](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-037-data-providers-and-toolkit-architecture-hygiene.md) |
| `[DEBT-038]` | `P2` | `@katlux/mcp` | Katlux MCP Server Hygiene: Hidden MCP Tools in `ListToolsRequestSchema`, Package.json Mutation in `create_preset`, Crawler Time/Count Bounds, and Untrusted Output Tagging | [DEBT-038](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-038-mcp-server-tool-visibility-and-crawler-bounds.md) |
| `[DEBT-040]` | `P2` | `root (CI & test tooling)` | CI/CD & Testing Infrastructure Hardening: Real Code Coverage Harness, Missing Lint Step, Workflow Permissions & Relative Task Links | [DEBT-040](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-040-ci-pipeline-hardening-and-real-test-coverage-harness.md) |
| `[DEBT-041]` | `P2` | `@katlux/toolkit`, `@katlux/providers` | Toolkit Virtualization & Bulk Architecture: KTree Consolidation with `useVirtualDataset`, Non-Reactive Prop Access, and Dataset Bulk Operations Contract | [DEBT-041](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-041-ktree-virtual-dataset-consolidation-and-bulk-operations-contract.md) |
| `[DEBT-042]` | `P2` | `@katlux/providers`, `docs` | Searchable Range Bucketing Architecture & Threat Model: Minimum Bucket Width Enforcement, Sensitive Field Restrictions & Zero-Leakage Claim Sanitization | [DEBT-042](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-042-range-bucketing-architecture-honesty-and-minimum-width-guards.md) |
| `[DEBT-043]` | `P2` | `root (release & docs)` | Open-Source Release Readiness: Monorepo Public Release Manifest, Breaking Change Event Aliases Grace Period & Automated Changelog Pipeline | [DEBT-043](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-043-open-source-release-readiness-changelog-and-event-compatibility.md) |
| `[DEBT-044]` | `P2` | `@katlux/mcp` | Public `@katlux/mcp` Repo-Agnostic Decoupling, Test Fixture Isolation & Git Runner Hardening | [DEBT-044](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-044-mcp-repo-agnostic-decoupling-and-test-fixture-isolation.md) |
| `[DEBT-045]` | `P2` | `Monorepo (@katlux/mcp, @katlux/providers, @katlux/toolkit, apps/showcase, tests)` | Explode Large Monolithic Files into Focused, Modular Submodules | [DEBT-045](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-045-explode-large-monolithic-files-into-submodules.md) |
| `[DEBT-046]` | `P2` | `@katlux/toolkit`, `@katlux/preset-modern` | Preset-Safe Component Architecture: Audit & Refactor `HTMLElement` References and DOM Queries for Custom Preset Compatibility | [DEBT-046](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-046-preset-safe-htmlelement-reference-audit-and-refactor.md) |

---

## 4. Cold Storage & Archives

> **Archive Registry**: For full indexed catalogs of completed tasks, resolved bugs, technical debt items, and milestone release manifests, see the [Archive Master Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/INDEX.md).

- **Archive Master Index**: [`todo/archive/INDEX.md`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/INDEX.md)
- **Milestone Release Archives**:
  - [v0.4.0-alpha WIP Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.4.0-alpha/INDEX.md) (with 44 closed specs in [`todo/archive/v0.4.0-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.4.0-alpha/tasks/))
  - [v0.3.0-alpha WIP Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/INDEX.md) (with 62 closed specs in [`todo/archive/v0.3.0-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/))
  - [v0.2.0-alpha Release Manifest & Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.2.0-alpha/INDEX.md) (with 65 closed specs in [`todo/archive/v0.2.0-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.2.0-alpha/tasks/))
  - [v0.1.1-alpha Release Manifest & Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.1.1-alpha/INDEX.md) (with 4 closed specs in [`todo/archive/v0.1.1-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.1.1-alpha/tasks/))
