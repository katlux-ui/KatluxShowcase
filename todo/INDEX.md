# Katlux Task & Engineering Index

> **AI Agent Notice**: This file is the single master registry. Do **not** read archive directories or past milestone files unless specifically asked. To work on an item, read **only** its linked atomic task spec file in `todo/tasks/`.

---

## 1. Active Feature Backlog

| ID | Priority | Target Milestone | Component / Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `[TASK-020]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Column Sorting UI (`allowSortButtons`) | [TASK-020](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-020-datatable-column-sorting-ui.md) |
| `[TASK-021]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Responsive Card Mode | [TASK-021](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-021-datatable-mobile-card-layout.md) |
| `[TASK-022]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Master-Detail & Expandable Rows | [TASK-022](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-022-datatable-expandable-row-details.md) |
| `[TASK-008]` | `P2` | `v0.3.0-alpha` | `@katlux/presets`, `@katlux/showcase` | Preset Visual Playground & Live Token Export | [TASK-008](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-008-preset-visual-playground.md) |
| `[TASK-009]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit` | KDrawer Sliding Overlay Panel Component | [TASK-009](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-009-kdrawer-sliding-overlay-panel.md) |
| `[TASK-010]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit` | KColorPicker Component (Native Browser Wrapper & Swatches) | [TASK-010](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-010-kcolorpicker-component.md) |
| `[TASK-011]` | `P1` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/presets` | Investigation: Standalone Vue 3 Support (No Nuxt) | [TASK-011](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-011-standalone-vue3-support.md) |
| `[TASK-006]` | `P2` | `v0.4.0-alpha` | `@katlux/providers`, `@katlux/toolkit` | WebSocket / SSE Real-time Reactive Provider & Tag Broadcast | [TASK-006](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-006-websocket-sse-reactive-provider.md) |
| `[TASK-013]` | `P2` | `v0.4.0-alpha` | `@katlux/providers` | Server-Side Distributed Cache Integrations | [TASK-013](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-013-distributed-cache-integrations.md) |
| `[TASK-064]` | `P2` | `v0.4.0-alpha` | `@katlux/toolkit`, `@katlux/providers` | Service-Agnostic Map Component (`<KMap>`) & Provider Architecture | [TASK-064](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-064-agnostic-map-component-and-provider-architecture.md) |
| `[TASK-065]` | `P2` | `v0.4.0-alpha` | `@katlux/toolkit` | Universal Video Player Component (`<KVideo>`) & Streaming Architecture | [TASK-065](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-065-kvideo-component-and-streaming-architecture.md) |
| `[TASK-066]` | `P2` | `v0.4.0-alpha` | `@katlux/toolkit`, `@katlux/providers` | WebRTC Real-Time Media Composable (`useWebRTC`) & Zero-Trust E2EE Stream Encryption | [TASK-066](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-066-webrtc-composable-and-e2ee-stream-encryption.md) |
| `[TASK-067]` | `P2` | `v0.4.0-alpha` | `@katlux/presets`, `apps/showcase` | New Presets Suite: Glassmorphic, Old-School, and Flat | [TASK-067](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-067-new-presets-glassmorphic-old-school-flat.md) |
| `[TASK-068]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit`, `apps/showcase` | KIcon Multi-Color Brand Icons & Dynamic Component Support | [TASK-068](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-068-kicon-brand-icons-and-component-support.md) |
| `[TASK-069]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit` | KGantt Mouse Drag-to-Pan (Move Timeline by Mouse Drag When Zoomed) | [TASK-069](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-069-kgantt-mouse-drag-to-pan-timeline.md) |

---

## 2. Active Bugs & Defects

| ID | Priority | Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- |
| `[BUG-063]` | `P0` | `@katlux/providers` | Offline Queue (`RequestQueue`) Persists Plaintext Encryption Keys in Browser Storage for Binary Payloads (`encryptBinary: true`) & Fails on `CryptoKey` / Request AAD | [BUG-063](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-063-offline-queue-encrypt-binary-key-leak-and-aad-replay.md) |
| `[BUG-064]` | `P1` | `@katlux/providers`, `@katlux/toolkit` | Concurrent On-Demand Batch Loading (`batchLoad: 'onDemand'`) Corrupts and Overwrites `allData` due to Single `_currentOnDemandBatch` Field | [BUG-064](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-064-concurrent-ondemand-batch-loading-corrupts-alldata.md) |
| `[BUG-065]` | `P1` | `@katlux/providers` | `AEncryptedClientProvider` Decrypted Row Cache (`_decryptedCache`) Never Invalidated on `update()`, `delete()`, `refresh()`, `setEncryption()`, or `allData` Replacement | [BUG-065](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-065-decrypted-row-cache-missing-invalidation-on-mutation-and-refresh.md) |
| `[BUG-066]` | `P0` | `@katlux/providers` | Searchable Encryption & Filter Rewriter: Range Query Empty Sets, Missing Domain Separation, Trigram Flattening, and Plaintext Injections | [BUG-066](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-066-searchable-encryption-and-filter-rewriter-defects.md) |
| `[BUG-067]` | `P0` | `@katlux/providers` | Filter Logic & Re-Indexing Failures: Missing Client Between Operator, Numeric Type Confusion, Normalization Loss, and Migration Bypass | [BUG-067](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-067-filter-logic-and-reindexing-failures.md) |
| `[BUG-068]` | `P0` | `@katlux/providers` | Cryptographic Core Engine: Strict Mode Raw/CryptoKey Rejections, `_warmedKey` Options Mutation, and Runtime Plaintext Detection Divergence | [BUG-068](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-068-crypto-core-strict-mode-warmed-key-and-plaintext-divergence.md) |
| `[BUG-069]` | `P0` | `@katlux/providers` | Cryptographic Providers: AES-CBC Missing AAD in HMAC, RSA/ECDH Parameter Ignorance, Stream Cipher Static Salt & Plaintext Error Leakage | [BUG-069](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-069-crypto-providers-cbc-aad-stream-cipher-and-error-leak.md) |
| `[BUG-070]` | `P0` | `@katlux/providers` | Data Providers: Active Filter Breaks Background Batch Streaming & `loadMore`, `fetchAll` Table Overwrite & Race Condition | [BUG-070](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-070-data-providers-active-filter-breaks-streaming-and-fetchall-overwrites-table.md) |
| `[BUG-071]` | `P0` | `@katlux/providers` | Client Data Providers: Optimistic Mutations Corrupt On-Demand Sparse Buffers, Unvisited Encrypted Rows Evaluate Ciphertext in `decryptedCache`, and Stale Responses Poison State | [BUG-071](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-071-client-providers-sparse-buffer-corruption-and-decryptedcache-leak.md) |
| `[BUG-072]` | `P0` | `@katlux/providers` | Server Data Providers: Missing Search Filter Rewriter (`rewriteEncryptedFilters`), Erroneous `hasMore` on Final Page, and Tree Provider `loadMore` Page Mutations | [BUG-072](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-072-server-providers-plain-filter-leak-and-hasmore-defects.md) |
| `[BUG-073]` | `P0` | `@katlux/toolkit` | Toolkit Date & Calendar: Unanchored Regex Day-Shift in Positive Timezones, UTC Midnight Negative Timezone Calendar Skew, and Form Date DeepClone Erasure | [BUG-073](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-073-date-picker-timezone-shifts-range-clear-and-form-date-erasure.md) |
| `[BUG-074]` | `P0` | `@katlux/toolkit`, `@katlux/preset-modern` | Toolkit Virtual Dataset & Scroller: Permanent Page Fetch Lockout on Error, Sequential LoadMore Server Virtual Bottleneck, and Function itemHeight CSS Desync | [BUG-074](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-074-virtual-dataset-error-lockout-server-bottleneck-and-itemheight-css.md) |
| `[BUG-075]` | `P0` | `@katlux/toolkit`, `@katlux/mcp` | Toolkit Component Architecture: `<MultiTabs>` Swallowing Declared Props, Removed Event Contracts Without Aliases, Production-Unsafe `fn.toString()` in `KBulkActions`, and Windows CLI `spawn EINVAL` | [BUG-075](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-075-multitabs-props-swallowed-bulk-actions-tostring-and-windows-cli.md) |
| `[BUG-076]` | `P0` | `@katlux/mcp` | Katlux MCP: Global Working Directory Confinement Escape, SMB UNC NetNTLMv2 Hash Leakage, and Permissive `package.json` Workspace Bypass | [BUG-076](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-076-mcp-workspace-confinement-escape-and-unc-smb-hash-leak.md) |
| `[BUG-077]` | `P0` | `@katlux/mcp` | Katlux MCP: Shallow Inline Secret Redaction (`includeCode`), Missing Realpath Denylist Evaluation, and ReDoS in `validateCode` | [BUG-077](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-077-mcp-shallow-secret-redaction-and-validate-code-redos.md) |
| `[BUG-078]` | `P0` | `root (release tooling)` | Release Pipeline (`publish.mjs`): Pre-Build Publishes Stale `dist/module.json` Version & Skipped Packages Publish Broken Dependencies | [BUG-078](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-078-publish-stale-dist-version-and-skipped-package-dependency-breakage.md) |
| `[BUG-079]` | `P0` | `apps/showcase` | Showcase Demo Secrets: Public RuntimeConfig HTML Payload Exposure, SSR Ephemeral Key Hydration Mismatch, and Static Passphrase Anti-Patterns | [BUG-079](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-079-showcase-public-runtimeconfig-secrets-and-ssr-hydration-mismatch.md) |

---

## 3. Active Technical Debt

| ID | Priority | Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- |
| `[DEBT-020]` | `P2` | `tests/bdd` | BDD Test Suite Cosmetic Assertions: Replace Shallow `page.locator('body').toBeVisible()` & No-Op `Then` Steps with Component Verifications | [DEBT-020](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-020-bdd-test-suite-cosmetic-assertions.md) |
| `[DEBT-034]` | `P2` | `tests/bdd`, `.github/workflows/ci.yml` | BDD Step Definitions Silent No-Op `When` Guards, Parameterized `Then` Checks, and CI BDD Step Restoration | [DEBT-034](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-034-bdd-step-definitions-silent-when-guards-and-fallback-locators.md) |
| `[DEBT-036]` | `P2` | `@katlux/providers` | Cryptographic & Search Hardening: PBKDF2 DoS Defense, OWASP Iteration Limits, AAD Canonicalization & Date/Bucket Precision | [DEBT-036](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-036-crypto-and-search-hardening-pbkdf2-aad-and-date-precision.md) |
| `[DEBT-037]` | `P2` | `@katlux/providers`, `@katlux/toolkit` | Data Providers & Toolkit Architecture: Selection State Modernization, SSR Cookie Passthrough, and Locale-Aware Sorting | [DEBT-037](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-037-data-providers-and-toolkit-architecture-hygiene.md) |
| `[DEBT-038]` | `P2` | `@katlux/mcp` | Katlux MCP Server Hygiene: Hidden MCP Tools in `ListToolsRequestSchema`, Package.json Mutation in `create_preset`, Crawler Time/Count Bounds, and Untrusted Output Tagging | [DEBT-038](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-038-mcp-server-tool-visibility-and-crawler-bounds.md) |
| `[DEBT-039]` | `P2` | `root (tooling & agent config)` | Agent Rules & Verification Hygiene: False-Positive `ai:check` Truncation, Scope Confinement & CI Parity | [DEBT-039](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-039-agent-rules-and-ai-check-truncation-ci-parity.md) |
| `[DEBT-040]` | `P2` | `root (CI & test tooling)` | CI/CD & Testing Infrastructure Hardening: Real Code Coverage Harness, Missing Lint Step, Workflow Permissions & Relative Task Links | [DEBT-040](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-040-ci-pipeline-hardening-and-real-test-coverage-harness.md) |

---

## 4. Cold Storage & Archives

> **Archive Registry**: For full indexed catalogs of completed tasks, resolved bugs, technical debt items, and milestone release manifests, see the [Archive Master Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/INDEX.md).

- **Archive Master Index**: [`todo/archive/INDEX.md`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/INDEX.md)
- **Milestone Release Archives**:
  - [v0.4.0-alpha WIP Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.4.0-alpha/INDEX.md) (with 44 closed specs in [`todo/archive/v0.4.0-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.4.0-alpha/tasks/))
  - [v0.3.0-alpha WIP Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/INDEX.md) (with 62 closed specs in [`todo/archive/v0.3.0-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/))
  - [v0.2.0-alpha Release Manifest & Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.2.0-alpha/INDEX.md) (with 65 closed specs in [`todo/archive/v0.2.0-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.2.0-alpha/tasks/))
  - [v0.1.1-alpha Release Manifest & Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.1.1-alpha/INDEX.md) (with 4 closed specs in [`todo/archive/v0.1.1-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.1.1-alpha/tasks/))
