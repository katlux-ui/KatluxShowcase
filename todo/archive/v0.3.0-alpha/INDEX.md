# Milestone v0.3.0-alpha Release Manifest & Task Index

> **Milestone Status**: WIP / In-Progress

---

## 1. Package Shipment Manifest

*(To be compiled upon release)*

---

## 2. Completed Epics & Engineering Tasks

| ID | Component / Package | Title | Spec File |
| :--- | :--- | :--- | :--- |
| `[BUG-017]` | `@katlux/toolkit` | KDatatable Select-All Flag Architecture | [BUG-017](./tasks/BUG-017-datatable-select-all-flag-and-unselected-rows.md) |
| `[BUG-018]` | `@katlux/providers` | Unsupported Operators on Blind Index Fields Leak Plaintext & Must Throw Error | [BUG-018](./tasks/BUG-018-bidx-unsupported-operator-sql-plaintext-leak.md) |
| `[BUG-019]` | `@katlux/providers` | Remove In-House SQL Generator from `rewriteEncryptedFilters` (No ORM Standard) | [BUG-019](./tasks/BUG-019-sql-rewriter-or-nand-nor-flattening.md) |
| `[BUG-020]` | `@katlux/providers` | Field-Level Encryption Cache Hit Yields Empty Table on Subsequent Renders | [BUG-020](./tasks/BUG-020-field-encryption-cache-hit-empty-table.md) |
| `[BUG-021]` | `@katlux/providers`, `@katlux/toolkit` | API Client Provider Virtual Scroll Fails on Page 2 and Server Provider Desync | [BUG-021](./tasks/BUG-021-api-provider-virtual-scroll-page2-and-server-desync.md) |
| `[BUG-022]` | `@katlux/toolkit`, `@katlux/presets` | Virtual Scrolling Calls `setCurrentPage` Per Viewport Page Triggering URL Rewrites | [BUG-022](./tasks/BUG-022-virtual-scroll-current-page-url-rewrite-storm.md) |
| `[BUG-023]` | `@katlux/toolkit` | Nuxt Dev Module Unprompted Repository File Injections & Outdated MCP Registration | [BUG-023](./tasks/BUG-023-nuxt-dev-repo-pollution-unapproved-mcp.md) |
| `[BUG-024]` | `@katlux/providers` | Request AAD Context Binding Inconsistent & Breaks POST vs GET Decryption | [BUG-024](./tasks/BUG-024-request-aad-post-vs-get-decryption-mismatch.md) |
| `[BUG-025]` | `@katlux/providers` | Strict Mode Decryption Bypassed via Attacker-Controlled Envelope AAD Flag | [BUG-025](./tasks/BUG-025-strict-mode-payload-aad-bypass.md) |
| `[BUG-026]` | `@katlux/providers` | Re-encryption Tool AAD Protocol Mismatch with Provider Envelope Standards | [BUG-026](./tasks/BUG-026-reencryption-tool-aad-protocol-mismatch.md) |
| `[BUG-027]` | `@katlux/providers` | Re-encryption Tool Downgrades String Key KDF to Unsalted Single SHA-256 | [BUG-027](./tasks/BUG-027-reencryption-tool-string-key-kdf-downgrade.md) |
| `[BUG-028]` | `@katlux/providers` | Fast Non-Cryptographic Passphrase Hash Oracle Stored in LocalStorage Cache Key | [BUG-028](./tasks/BUG-028-passphrase-fast-hash-cache-key-oracle.md) |
| `[BUG-029]` | `@katlux/providers` | Node Decryption Wipes Entire Row on Cell Failure & Missing Salt Cache Causes DoS | [BUG-029](./tasks/BUG-029-node-crypto-cell-failure-row-wipe-and-pbkdf2-dos.md) |
| `[BUG-030]` | `@katlux/providers` | Blind Index Defaults to Data Key with Raw Unstretched HMAC (Passphrase Compromise) | [BUG-030](./tasks/BUG-030-blind-index-key-defaults-to-data-key-raw-hmac.md) |
| `[BUG-031]` | `@katlux/providers` | Compound Filters Silently Drop Unindexed Fields Returning Unfiltered Records | [BUG-031](./tasks/BUG-031-compound-filter-unindexed-field-silent-drop.md) |
| `[BUG-032]` | `@katlux/providers` | Trigram Substring Search False Positives & Short-Query False Negatives | [BUG-032](./tasks/BUG-032-trigram-substring-false-positives-and-short-queries.md) |
| `[BUG-033]` | `@katlux/providers`, `@katlux/toolkit` | Equality Normalization Divergence Between Plain and Encrypted Paths (Turkish Locale) | [BUG-033](./tasks/BUG-033-equality-normalization-divergence-turkish-locale.md) |
| `[BUG-034]` | `apps/showcase` | Showcase Server Plaintext Query Leak Contradicts "Zero Plaintext Over HTTP" Claim | [BUG-034](./tasks/BUG-034-showcase-zero-plaintext-http-claim-mismatch.md) |
| `[BUG-035]` | `@katlux/providers` | API Client Provider Ciphertext Retention in allData & Double-Decryption Elimination | [BUG-035](./tasks/BUG-035-api-provider-double-decryption-strict-mode.md) |
| `[BUG-036]` | `@katlux/providers` | SSR HTML Leaks Decrypted Plaintext Despite `decryptOnSSR: false` | [BUG-036](./tasks/BUG-036-ssr-html-leaks-plaintext-despite-decryptonssr-false.md) |
| `[BUG-037]` | `@katlux/providers` | Optimistic Mutations Break Encrypted-at-Rest Invariant and Blind Index Ingestion | [BUG-037](./tasks/BUG-037-optimistic-mutations-break-encrypted-invariants.md) |
| `[BUG-038]` | `@katlux/preset-modern`, `@katlux/toolkit` | Modern Preset Virtual Table Row Height Calculation Desync (40px vs 56px) | [BUG-038](./tasks/BUG-038-modern-preset-datatable-row-height-desync.md) |
| `[BUG-039]` | `@katlux/toolkit`, `@katlux/providers` | Raw Encrypted Envelope JSON Rendered in Virtual Table Cells and Stuck Post-Sort | [BUG-039](./tasks/BUG-039-raw-encrypted-json-rendered-in-virtual-cells.md) |
| `[BUG-040]` | `scripts/` | Arbitrary File Overwrite & Path Traversal via Unsanitized Keys in `add-ai-reference.mjs` | [BUG-040](./tasks/BUG-040-arbitrary-path-traversal-add-ai-reference.md) |
| `[BUG-041]` | `@katlux/toolkit` | KGantt Global Window Capture-Click Listener Swallows All Page Clicks for 100ms Post-Drag | [BUG-041](./tasks/BUG-041-gantt-drag-capture-click-swallows-page-clicks.md) |
| `[BUG-042]` | `@katlux/providers` | Client Providers Compare Raw Encrypted Envelopes in Local Filter & Sort (Equal/In Mismatch & Silent No-Op Sort) | [BUG-042](./tasks/BUG-042-client-filtering-and-sorting-encrypted-envelopes.md) |
| `[BUG-043]` | `@katlux/providers` | Flat Provider Re-decrypts on Every Render Cycle & Overwrites `_rowMap` with Plaintext on `pageSize <= 0` | [BUG-043](./tasks/BUG-043-flat-provider-render-redecryption-and-rowmap-inconsistency.md) |
| `[BUG-044]` | `@katlux/toolkit`, `@katlux/preset-modern` | Non-Reactive Provider Property Reads (`rowMap`, `sortList`, `filter.active`) in Computed and Watch Sources Break Vue Reactivity | [BUG-044](./tasks/BUG-044-non-reactive-provider-reads-in-computed-and-watch.md) |
| `[BUG-045]` | `@katlux/toolkit` | Dataset-Scope "Select All" Breaks Bulk Actions Contract in Virtual Mode (`visible` Scope Fallback & Header Checkbox) | [BUG-045](./tasks/BUG-045-dataset-scope-select-all-bulk-actions-contract-break.md) |
| `[BUG-046]` | `@katlux/providers` | Server Request Deduplication Lacks Session Context/Cookie Forwarding, Abort Fan-Out & `useRequestEvent` SSR Crash | [BUG-046](./tasks/BUG-046-server-dedup-context-isolation-and-abort-signal-defects.md) |
| `[TASK-029]` | `@katlux/providers` | Epic: Rogue-Admin Hardening & Cryptographic Defenses (Security Audit Feedback) | [TASK-029](./tasks/TASK-029-rogue-admin-crypto-hardening-epic.md) |
| ↳ `[TASK-029-1]` | `@katlux/providers` | Context-Bound AEAD & Dynamic AAD Extensions (`aadFields`, `aad` callback) | [TASK-029-1](./tasks/TASK-029-1-aad-context-binding-extensions.md) |
| ↳ `[TASK-029-2]` | `@katlux/providers` | Strict Decryption Mode, Algorithm Whitelisting & Per-Field Error Reporting | [TASK-029-2](./tasks/TASK-029-2-strict-decryption-algorithm-whitelisting.md) |
| ↳ `[TASK-029-3]` | `@katlux/providers` | Built-in Keyring & Multi-Key Rotation Manager (`keys`, `activeKid`, `allowedKids`) | [TASK-029-3](./tasks/TASK-029-3-builtin-keyring-key-rotation.md) |
| ↳ `[TASK-029-4]` | `@katlux/providers` | Atomic Account Key Re-wrapping Helper (`CKeyManager.rewrapAccountKeyForUser`) | [TASK-029-4](./tasks/TASK-029-4-atomic-account-key-rewrapping.md) |
| ↳ `[TASK-029-5]` | `@katlux/providers` | Signing Helpers, Canonical JSON (JCS) & Access Grant Verification | [TASK-029-5](./tasks/TASK-029-5-signing-helpers-canonical-json-grants.md) |
| ↳ `[TASK-029-6]` | `@katlux/providers` | Domain-Separated Key Derivation Helper (`deriveAuthAndEncryptionKeys`) | [TASK-029-6](./tasks/TASK-029-6-domain-separated-key-derivation.md) |
| `[TASK-030]` | `@katlux/providers` | Cryptographic Key Management, Field-Level Ciphers & Pre-Encrypted Provider Ingestion | [TASK-030](./tasks/TASK-030-key-management-field-encryption-preencrypted-provider-ingest.md) |
| `[TASK-036]` | `@katlux/providers` | Web Streams Chunked AEAD Encryption for Large Payloads | [TASK-036](./tasks/TASK-036-web-streams-chunked-aead-encryption.md) |
| `[TASK-037]` | `@katlux/providers` | Master Passphrase Re-Keying & Asymmetric Keypair Lifecycle Pipeline | [TASK-037](./tasks/TASK-037-passphrase-rekeying-and-keypair-lifecycle.md) |
| `[TASK-038]` | `@katlux/providers` | Cryptographic Key Pinning Store (TOFU) & Reset Attestation Protocol | [TASK-038](./tasks/TASK-038-cryptographic-key-pinning-and-attestations.md) |
| `[TASK-039]` | `@katlux/providers` | Multi-KID Blind Index Search & Query Resolution | [TASK-039](./tasks/TASK-039-multi-kid-blind-index-search-and-resolution.md) |
| `[TASK-044]` | `@katlux/providers` | Pluggable Batch Re-Encryption & Key Migration Orchestrator | [TASK-044](./tasks/TASK-044-batch-reencryption-migration-orchestrator.md) |
| `[DEBT-016]` | Skills, MCP, Showcase, Providers, Toolkit | Strict Type Safety: Eliminate `any` and `unknown` for AI Token Efficiency & Zero-Drift Contracts | [DEBT-016](./tasks/DEBT-016-strict-typesafety-eliminate-any-unknown.md) |
| `[TASK-045]` | `@katlux/mcp`, `@katlux/providers` | MCP Type Server & Domain-Atomic Types Refactoring (`katlux_get_type`) | [TASK-045](./tasks/TASK-045-mcp-get-type-server.md) |
| `[TASK-046]` | `@katlux/mcp` | Decomposed & Modular Scaffolding MCP Suite (Components, Providers, Patterns) | [TASK-046](./tasks/TASK-046-modular-scaffolding-mcp.md) |
| `[TASK-047]` | `@katlux/mcp` | Batch Tool Invocation & Array Input for Extreme AI Token Efficiency | [TASK-047](./tasks/TASK-047-batch-mcp-tools.md) |
| `[TASK-048]` | `@katlux/toolkit`, `@katlux/mcp` | Strictly-Typed `keyof T` Polymorphic Column & Form Shorthand Overloads (`defineColumns`) | [TASK-048](./tasks/TASK-048-keyof-t-shorthand-overloads.md) |
| `[TASK-049]` | `@katlux/mcp` | Scaffolding Density Modes (`minimal` vs `full`) for Maximum Token Pruning | [TASK-049](./tasks/TASK-049-scaffolding-density-modes.md) |
| `[TASK-050]` | `@katlux/toolkit`, `@katlux/providers`, `@katlux/mcp` | Zero-Import Nuxt Auto-Registration for Providers & Enums (`@katlux/providers`) | [TASK-050](./tasks/TASK-050-zero-import-nuxt-auto-registration.md) |
| `[TASK-051]` | `@katlux/toolkit`, `@katlux/mcp`, `apps/showcase` | AI-Condensed Typechecker & Diagnostic Script (`npm run ai:check`) for Monorepo & Katlux Ecosystem | [TASK-051](./tasks/TASK-051-ai-condensed-typechecker.md) |
| `[TASK-052]` | `@katlux/mcp` | Polymorphic Tool Consolidation (`katlux_query`) to Stop Passive System-Prompt Drain | [TASK-052](./tasks/TASK-052-polymorphic-tool-consolidation.md) |
| `[TASK-053]` | `Scripts / Build / Workspace` | AI Token Efficiency: Ultra-Compact Test Runner (`ai:test`), Git-Delta Testing & Build Optimization | [TASK-053](./tasks/TASK-053-ai-compact-test-runner-and-build-optimization.md) |
| `[TASK-054]` | `@katlux/providers` | Client-Side DataProviders: Sequential Batch Ingestion via Standard Pagination Protocol | [TASK-054](./tasks/TASK-054-clientside-dataproviders-batch-ingestion.md) |
| `[BUG-047]` | `apps/showcase`, `@katlux/toolkit` | Fix Failing Unit Tests in Layout Mobile Menu & KDatatable Dataset Selection Readonly Error | [BUG-047](./tasks/BUG-047-fix-failing-unit-tests-mobile-menu-and-datatable-selection.md) |
| `[DEBT-021]` | `@katlux/mcp`, `scripts/` | MCP Scaffolding Manifest Sync, Arbitrary CWD Confinement & Release Tooling Tag Convergence | [DEBT-021](./tasks/DEBT-021-mcp-scaffolding-manifest-and-release-tooling.md) |
| `[DEBT-023]` | `@katlux/toolkit`, `@katlux/preset-modern` | Toolkit `sideEffects` Whitelist, `MultiTabs` Component Alias & Lingering Component Parity Fixes | [DEBT-023](./tasks/DEBT-023-sideeffects-whitelist-and-multitabs-alias.md) |
| `[DEBT-025]` | `@katlux/toolkit`, `@katlux/preset-modern` | Toolkit Dead Code Pruning, Deep Watcher Optimization & Modern KDatatable Footer Virtual Parity | [DEBT-025](./tasks/DEBT-025-toolkit-dead-code-pruning-and-modern-footer-parity.md) |
| `[DEBT-027]` | `@katlux/toolkit`, `@katlux/mcp`, `tests/` | Resolve Monorepo Typecheck Errors (`useKatluxForm`, `KDatatable` Virtual Tests, MCP) & Enforce CI Typecheck Gate | [DEBT-027](./tasks/DEBT-027-resolve-monorepo-typecheck-errors.md) |
| `[DEBT-028]` | `@katlux/providers`, `@katlux/toolkit`, `apps/showcase` | Searchable Encryption Threat Model Documentation, Field Suitability Matrix & `autoAiReference` Documentation | [DEBT-028](./tasks/DEBT-028-searchable-encryption-threat-model-and-field-suitability-matrix.md) |
| `[TASK-033]` | `@katlux/toolkit`, `@katlux/presets`, `@katlux/showcase` | Katlux Brand Identity: Custom Logo, Favicon, and Multi-Preset Theme Integration | [TASK-033](./tasks/TASK-033-katlux-logo-and-favicon.md) |
| `[TASK-004]` | `@katlux/toolkit` | KDatePicker Range Selection Mode | [TASK-004](./tasks/TASK-004-datepicker-range-mode.md) |





