# Katlux Task & Engineering Index

> **AI Agent Notice**: This file is the single master registry. Do **not** read archive directories or past milestone files unless specifically asked. To work on an item, read **only** its linked atomic task spec file in `todo/tasks/`.

---

## 1. Active Feature Backlog

| ID | Priority | Target Milestone | Component / Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `[TASK-004]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit` | KDatePicker Range Selection Mode | [TASK-004](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-004-datepicker-range-mode.md) |
| `[TASK-020]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Column Sorting UI (`allowSortButtons`) | [TASK-020](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-020-datatable-column-sorting-ui.md) |
| `[TASK-021]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Responsive Card Mode | [TASK-021](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-021-datatable-mobile-card-layout.md) |
| `[TASK-022]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Master-Detail & Expandable Rows | [TASK-022](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-022-datatable-expandable-row-details.md) |
| `[TASK-008]` | `P2` | `v0.3.0-alpha` | `@katlux/presets`, `@katlux/showcase` | Preset Visual Playground & Live Token Export | [TASK-008](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-008-preset-visual-playground.md) |
| `[TASK-011]` | `P1` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/presets` | Investigation: Standalone Vue 3 Support (No Nuxt) | [TASK-011](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-011-standalone-vue3-support.md) |
| `[TASK-033]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/presets`, `@katlux/showcase` | Katlux Brand Identity: Custom Logo, Favicon, & Theme Integration | [TASK-033](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-033-katlux-logo-and-favicon.md) |
| `[TASK-006]` | `P2` | `v0.4.0-alpha` | `@katlux/providers` | WebSocket / SSE Real-time Reactive Provider | [TASK-006](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-006-websocket-sse-reactive-provider.md) |
| `[TASK-013]` | `P2` | `v0.4.0-alpha` | `@katlux/providers` | Server-Side Distributed Cache Integrations | [TASK-013](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-013-distributed-cache-integrations.md) |
| `[RFC-001]` | `P2` | `v0.4.0-alpha` | `@katlux/providers` | Encrypted Field Filtering & Search Architecture | [RFC-001](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/RFC-001-encrypted-search-and-filtering.md) |
| `[TASK-031]` | `P2` | `v0.4.0-alpha` | `@katlux/providers` | Encrypted Range Queries & Shadow Bucketing | [TASK-031](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-031-encrypted-range-queries-shadow-bucketing.md) |
| `[TASK-032]` | `P2` | `v0.4.0-alpha` | `@katlux/providers` | Server Data Providers Encrypted Query Middleware | [TASK-032](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-032-server-provider-encrypted-query-middleware.md) |
| `[TASK-055]` | `P3` | `v0.4.0-alpha` | `@katlux/providers` | Client-Side DataProviders: On-Demand Batch Loading Strategy (`batchLoad: "onDemand"`) | [TASK-055](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-055-clientside-dataproviders-ondemand-batch-loading.md) |
| `[TASK-056]` | `P2` | `v0.4.0-alpha` | `@katlux/mcp`, `@katlux/toolkit` | Preset Component Boilerplate Scaffolding Tool & AI Token Efficiency Strategy | [TASK-056](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-056-preset-component-boilerplate-scaffolding.md) |

---

## 2. Active Bugs & Defects

| ID | Priority | Target Milestone | Component / Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `[BUG-022]` | `P1` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/presets` | Virtual Scrolling Calls `setCurrentPage` Per Viewport Page Triggering URL Rewrites | [BUG-022](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-022-virtual-scroll-current-page-url-rewrite-storm.md) |
| `[BUG-023]` | `P1` | `v0.3.0-alpha` | `@katlux/toolkit` | ~~Nuxt Dev Module Unprompted Repository File Injections & Outdated MCP Registration~~ `[CLOSED]` | [BUG-023](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-023-nuxt-dev-repo-pollution-unapproved-mcp.md) |
| `[BUG-024]` | `P2` | `v0.3.0-alpha` | `@katlux/providers` | ~~Request AAD Context Binding Inconsistent & Breaks POST vs GET Decryption~~ `[CLOSED]` | [BUG-024](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-024-request-aad-post-vs-get-decryption-mismatch.md) |
| `[BUG-025]` | `P2` | `v0.3.0-alpha` | `@katlux/providers` | ~~Strict Mode Decryption Bypassed via Attacker-Controlled Envelope AAD Flag~~ `[CLOSED]` | [BUG-025](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-025-strict-mode-payload-aad-bypass.md) |
| `[BUG-026]` | `P2` | `v0.3.0-alpha` | `@katlux/providers` | ~~Re-encryption Tool AAD Protocol Mismatch with Provider Envelope Standards~~ `[CLOSED]` | [BUG-026](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-026-reencryption-tool-aad-protocol-mismatch.md) |
| `[BUG-027]` | `P2` | `v0.3.0-alpha` | `@katlux/providers` | ~~Re-encryption Tool Downgrades String Key KDF to Unsalted Single SHA-256~~ `[CLOSED]` | [BUG-027](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-027-reencryption-tool-string-key-kdf-downgrade.md) |
| `[BUG-028]` | `P2` | `v0.3.0-alpha` | `@katlux/providers` | ~~Fast Non-Cryptographic Passphrase Hash Oracle Stored in LocalStorage Cache Key~~ `[CLOSED]` | [BUG-028](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-028-passphrase-fast-hash-cache-key-oracle.md) |
| `[BUG-029]` | `P2` | `v0.3.0-alpha` | `@katlux/providers` | ~~Node Decryption Wipes Entire Row on Cell Failure & Missing Salt Cache Causes DoS~~ `[CLOSED]` | [BUG-029](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-029-node-crypto-cell-failure-row-wipe-and-pbkdf2-dos.md) |
| `[BUG-030]` | `P2` | `v0.3.0-alpha` | `@katlux/providers` | ~~Blind Index Defaults to Data Key with Raw Unstretched HMAC (Passphrase Compromise)~~ `[CLOSED]` | [BUG-030](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-030-blind-index-key-defaults-to-data-key-raw-hmac.md) |
| `[BUG-031]` | `P2` | `v0.3.0-alpha` | `@katlux/providers` | ~~Compound Filters Silently Drop Unindexed Fields Returning Unfiltered Records~~ `[CLOSED]` | [BUG-031](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-031-compound-filter-unindexed-field-silent-drop.md) |
| `[BUG-032]` | `P2` | `v0.3.0-alpha` | `@katlux/providers` | ~~Trigram Substring Search False Positives & Short-Query False Negatives~~ `[CLOSED]` | [BUG-032](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-032-trigram-substring-false-positives-and-short-queries.md) |
| `[BUG-033]` | `P2` | `v0.3.0-alpha` | `@katlux/providers`, `@katlux/toolkit` | ~~Equality Normalization Divergence Between Plain and Encrypted Paths (Turkish Locale)~~ `[CLOSED]` | [BUG-033](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-033-equality-normalization-divergence-turkish-locale.md) |
| `[BUG-034]` | `P2` | `v0.3.0-alpha` | `apps/showcase` | ~~Showcase Server Plaintext Query Leak Contradicts "Zero Plaintext Over HTTP" Claim~~ `[CLOSED]` | [BUG-034](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-034-showcase-zero-plaintext-http-claim-mismatch.md) |
| `[BUG-035]` | `P1` | `v0.3.0-alpha` | `@katlux/providers` | ~~API Client Provider Ciphertext Retention in allData & Double-Decryption Elimination~~ `[CLOSED]` | [BUG-035](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-035-api-provider-double-decryption-strict-mode.md) |
| `[BUG-036]` | `P1` | `v0.3.0-alpha` | `@katlux/providers` | ~~SSR HTML Leaks Decrypted Plaintext Despite `decryptOnSSR: false`~~ `[CLOSED]` | [BUG-036](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-036-ssr-html-leaks-plaintext-despite-decryptonssr-false.md) |
| `[BUG-037]` | `P1` | `v0.3.0-alpha` | `@katlux/providers` | ~~Optimistic Mutations Break Encrypted-at-Rest Invariant and Blind Index Ingestion~~ `[CLOSED]` | [BUG-037](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-037-optimistic-mutations-break-encrypted-invariants.md) |
| `[BUG-038]` | `P1` | `v0.3.0-alpha` | `@katlux/preset-modern`, `@katlux/toolkit` | ~~Modern Preset Virtual Table Row Height Calculation Desync (40px vs 56px)~~ `[CLOSED]` | [BUG-038](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-038-modern-preset-datatable-row-height-desync.md) |
| `[BUG-039]` | `P1` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/providers` | ~~Raw Encrypted Envelope JSON Rendered in Virtual Table Cells and Stuck Post-Sort~~ `[CLOSED]` | [BUG-039](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-039-raw-encrypted-json-rendered-in-virtual-cells.md) |
| `[BUG-040]` | `P0` | `v0.3.0-alpha` | `scripts/` | ~~Arbitrary File Overwrite & Path Traversal via Unsanitized Keys in `add-ai-reference.mjs`~~ `[CLOSED]` | [BUG-040](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-040-arbitrary-path-traversal-add-ai-reference.md) |
| `[BUG-041]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit` | ~~KGantt Global Window Capture-Click Listener Swallows All Page Clicks for 100ms Post-Drag~~ `[CLOSED]` | [BUG-041](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-041-gantt-drag-capture-click-swallows-page-clicks.md) |
| `[BUG-042]` | `P1` | `v0.3.0-alpha` | `@katlux/providers` | ~~Client Providers Compare Raw Encrypted Envelopes in Local Filter & Sort (Equal/In Mismatch & Silent No-Op Sort)~~ `[CLOSED]` | [BUG-042](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-042-client-filtering-and-sorting-encrypted-envelopes.md) |
| `[BUG-043]` | `P2` | `v0.3.0-alpha` | `@katlux/providers` | ~~Flat Provider Re-decrypts on Every Render Cycle & Overwrites `_rowMap` with Plaintext on `pageSize <= 0`~~ `[CLOSED]` | [BUG-043](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-043-flat-provider-render-redecryption-and-rowmap-inconsistency.md) |
| `[BUG-044]` | `P1` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | ~~Non-Reactive Provider Property Reads (`rowMap`, `sortList`, `filter.active`) in Computed and Watch Sources Break Vue Reactivity~~ `[CLOSED]` | [BUG-044](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-044-non-reactive-provider-reads-in-computed-and-watch.md) |
| `[BUG-045]` | `P1` | `v0.3.0-alpha` | `@katlux/toolkit` | ~~Dataset-Scope "Select All" Breaks Bulk Actions Contract in Virtual Mode (`visible` Scope Fallback & Header Checkbox)~~ `[CLOSED]` | [BUG-045](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-045-dataset-scope-select-all-bulk-actions-contract-break.md) |
| `[BUG-046]` | `P1` | `v0.3.0-alpha` | `@katlux/providers` | ~~Server Request Deduplication Lacks Session Context/Cookie Forwarding, Abort Fan-Out & `useRequestEvent` SSR Crash~~ `[CLOSED]` | [BUG-046](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-046-server-dedup-context-isolation-and-abort-signal-defects.md) |

---

## 3. Active Technical Debt

| ID | Priority | Target Milestone | Component / Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `[DEBT-017]` | `P3` | `v0.4.0-alpha` | `@katlux/providers` | Cryptographic Primitives, Key Lifecycle & Storage Hardening (Minor Audit Findings) | [DEBT-017](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-017-core-encryption-and-migration-minor-hardening.md) |
| `[DEBT-018]` | `P3` | `v0.4.0-alpha` | `@katlux/providers` | Searchable Encryption Domain Separation, Index Migration & Sorting Guards | [DEBT-018](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-018-searchable-encryption-domain-separation-and-token-guards.md) |
| `[DEBT-019]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | Consolidate Duplicate Virtual Dataset, Selection, and Decryption Logic into Shared `useVirtualDataset` Composable | [DEBT-019](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-019-virtual-dataset-logic-duplication-bridge.md) |
| `[DEBT-020]` | `P3` | `v0.4.0-alpha` | `tests/bdd` | BDD Test Suite Cosmetic Assertions: Replace Shallow `page.locator('body').toBeVisible()` with Component Verifications | [DEBT-020](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-020-bdd-test-suite-cosmetic-assertions.md) |
| `[DEBT-021]` | `P2` | `v0.3.0-alpha` | `@katlux/mcp`, `scripts/` | MCP Scaffolding Manifest Sync, Arbitrary CWD Confinement & Release Tooling Tag Convergence | [DEBT-021](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-021-mcp-scaffolding-manifest-and-release-tooling.md) |
| `[DEBT-022]` | `P3` | `v0.4.0-alpha` | `apps/showcase`, `.agents/skills` | Centralize & Sanitize Hardcoded Secret Passphrases Across Showcase Component Pages and Skill Documentation | [DEBT-022](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-022-showcase-hardcoded-passphrases-cleanup.md) |
| `[DEBT-023]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | Toolkit `sideEffects` Whitelist, `MultiTabs` Component Alias & Lingering Component Parity Fixes | [DEBT-023](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-023-sideeffects-whitelist-and-multitabs-alias.md) |
| `[DEBT-024]` | `P2` | `v0.4.0-alpha` | `@katlux/providers` | Provider Cache Invalidation Scope, LocalStorage Write Amplification & Secret Export Hygiene | [DEBT-024](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-024-provider-cache-invalidation-and-secret-hygiene.md) |
| `[DEBT-025]` | `P2` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | Toolkit Dead Code Pruning, Deep Watcher Optimization & Modern KDatatable Footer Virtual Parity | [DEBT-025](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-025-toolkit-dead-code-pruning-and-modern-footer-parity.md) |
| `[DEBT-026]` | `P3` | `v0.4.0-alpha` | `tests/`, `apps/showcase` | Test Suite Ref-API Mock Cleanup, Coverage Thresholds & Missing Showcase Demos | [DEBT-026](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-026-test-suite-ref-mock-cleanup-and-showcase-parity.md) |
| `[DEBT-027]` | `P1` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/mcp`, `tests/` | Resolve Monorepo Typecheck Errors (`useKatluxForm`, `KDatatable` Virtual Tests, MCP) & Enforce CI Typecheck Gate | [DEBT-027](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-027-resolve-monorepo-typecheck-errors.md) |
| `[DEBT-028]` | `P2` | `v0.3.0-alpha` | `@katlux/providers`, `@katlux/toolkit`, `apps/showcase` | Searchable Encryption Threat Model Documentation, Field Suitability Matrix & `autoAiReference` Documentation | [DEBT-028](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-028-searchable-encryption-threat-model-and-field-suitability-matrix.md) |
| `[DEBT-029]` | `P2` | `v0.4.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | Audit and Standardize Pure Vue 3 `update:*` Event Contracts Across Toolkit Components | [DEBT-029](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-029-audit-and-standardize-pure-update-event-contracts.md) |

---

## 4. Cold Storage & Archives

> **Archive Registry**: For full indexed catalogs of completed tasks, resolved bugs, technical debt items, and milestone release manifests, see the [Archive Master Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/INDEX.md).

- **Archive Master Index**: [`todo/archive/INDEX.md`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/INDEX.md)
- **Milestone Release Archives**:
  - [v0.3.0-alpha WIP Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/INDEX.md) (with 25 closed specs in [`todo/archive/v0.3.0-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/))
  - [v0.2.0-alpha Release Manifest & Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.2.0-alpha/INDEX.md) (with 65 closed specs in [`todo/archive/v0.2.0-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.2.0-alpha/tasks/))
  - [v0.1.1-alpha Release Manifest & Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.1.1-alpha/INDEX.md) (with 4 closed specs in [`todo/archive/v0.1.1-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.1.1-alpha/tasks/))
