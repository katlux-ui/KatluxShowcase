# Katlux Task & Engineering Index

> **AI Agent Notice**: This file is the single master registry. Do **not** read archive directories or past milestone files unless specifically asked. To work on an item, read **only** its linked atomic task spec file in `todo/tasks/`.

---

## 1. Feature Backlog (🛑 FROZEN — Stabilization & Defect Burn-Down Period)

> **STRICT FEATURE FREEZE IN EFFECT**: All new feature development is paused. No new components, presets, or architecture expansions will be merged until all active bugs (`BUG-063` through `BUG-084`) and technical debts (`DEBT-020`, `DEBT-034`, `DEBT-036`–`DEBT-043`) are resolved, verified, and hardened.

| ID | Status | Target Milestone | Component / Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `[TASK-006]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers`, `@katlux/toolkit` | WebSocket / SSE Real-time Reactive Provider & Tag Broadcast Architecture | [TASK-006](tasks/TASK-006-websocket-sse-reactive-provider.md) |
| `[TASK-008]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/presets`, `@katlux/showcase` | Preset Visual Playground & Live Token Export | [TASK-008](tasks/TASK-008-preset-visual-playground.md) |
| `[TASK-011]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/presets` | Investigation: Standalone Vue 3 Support Without Nuxt (CSR-Only, No SSR) | [TASK-011](tasks/TASK-011-standalone-vue3-support.md) |
| `[TASK-013]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` | Server-Side Distributed Cache Integrations (Redis, Key-Value DB, Nitro Unstorage) | [TASK-013](tasks/TASK-013-distributed-cache-integrations.md) |
| `[TASK-020]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Built-in Interactive Column Sorting UI (Single & Multi-Sort with Baseline State) | [TASK-020](tasks/TASK-020-datatable-column-sorting-ui.md) |
| `[TASK-021]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Responsive Card / Stacked Layout Mode | [TASK-021](tasks/TASK-021-datatable-mobile-card-layout.md) |
| `[TASK-022]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Master-Detail & Expandable Row Details Mode | [TASK-022](tasks/TASK-022-datatable-expandable-row-details.md) |
| `[DEBT-048]` | `[~] IN PROGRESS` | `v0.4.0-alpha` | `@katlux/providers` (`packages/katlux-providers/services/**`), `@katlux/toolkit` | Increase Unit Test Branch Coverage to Meet 80% Global Threshold | [DEBT-048](tasks/DEBT-048-increase-unit-test-branch-coverage-to-meet-80-global-threshold.md) |
| `[DEBT-053]` | `[x] CLOSED` | `v0.4.0-alpha` | `@katlux/providers` | Eliminate EncryptionProvider Duplication & Overengineering (Unified Envelope Pipeline & Option Forwarding) | [DEBT-053](tasks/DEBT-053-eliminate-encryptionprovider-duplication-overengineering-unified.md) |
| `[DEBT-057]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` | Replace AEncryptionProvider base-to-subclass `as any` key peeks with typed protected hooks | [DEBT-057](tasks/DEBT-057-replace-aencryptionprovider-base-to-subclass-as-any-key-peeks-wi.md) |
| `[DEBT-058]` | `[x] CLOSED` | `v0.4.0-alpha` | `@katlux/providers` | Unify AEncryptionProvider._decryptRecordFields batchSession and non-session retry paths | [DEBT-058](tasks/DEBT-058-unify-aencryptionprovider-decryptrecordfields-batchsession-and-n.md) |
| `[DEBT-059]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` | Deduplicate PBKDF2 iteration validation and clamping across symmetric providers | [DEBT-059](tasks/DEBT-059-deduplicate-pbkdf2-iteration-validation-and-clamping-across-symm.md) |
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
| `[TASK-112]` | `[ ] TODO` | `v0.4.0-alpha` | tests/toolkit/**, presets/** | Create Preset Validation Tool for Built-in and 3rd-Party Custom Presets | [TASK-112](tasks/TASK-112-create-preset-validation-tool-for-built-in-and-3rd-party-custom.md) |
| `[TASK-116]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit` | KDrawer Sliding Overlay Panel Component | [TASK-116](tasks/TASK-116-kdrawer-sliding-overlay-panel.md) |
| `[TASK-117]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit` | KColorPicker Component (Native Browser Wrapper & Swatches) | [TASK-117](tasks/TASK-117-kcolorpicker-component.md) |
| `[TASK-118]` | `[x] CLOSED` | `v0.4.0-alpha` | @katlux/providers | EncryptionProvider Design Alignment & Unified Option Forwarding | [TASK-118](tasks/TASK-118-encryptionprovider-design-alignment-unified-option-forwarding.md) |
| `[TASK-119]` | `[x] CLOSED` | `v0.4.0-alpha` | @katlux/providers | Unify EncryptionProvider Envelope & Record Pipeline | [TASK-119](tasks/TASK-119-unify-encryptionprovider-envelope-record-pipeline.md) |
| `[TASK-120]` | `[x] CLOSED` | `v0.4.0-alpha` | @katlux/providers | Consolidate Symmetric EncryptionProvider KDF Guard & Salt Cache | [TASK-120](tasks/TASK-120-consolidate-symmetric-encryptionprovider-kdf-guard-salt-cache.md) |
| `[TASK-121]` | `[x] CLOSED` | `v0.4.0-alpha` | @katlux/providers | Consolidate Asymmetric EncryptionProvider Keyring Helpers (RSA & ECDH) | [TASK-121](tasks/TASK-121-consolidate-asymmetric-encryptionprovider-keyring-helpers-rsa-ec.md) |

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
