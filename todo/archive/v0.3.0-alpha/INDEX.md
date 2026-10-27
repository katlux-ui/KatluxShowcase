# Milestone v0.3.0-alpha Release Manifest & Task Index

> **Milestone Status**: WIP / In-Progress

---

## 1. Package Shipment Manifest

*(To be compiled upon release)*

---

## 2. Completed Epics & Engineering Tasks

| ID | Component / Package | Title | Spec File |
| :--- | :--- | :--- | :--- |
| `[BUG-017]` | `@katlux/toolkit` | KDatatable Select-All Flag Architecture | [BUG-017](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/BUG-017-datatable-select-all-flag-and-unselected-rows.md) |
| `[BUG-018]` | `@katlux/providers` | Unsupported Operators on Blind Index Fields Leak Plaintext & Must Throw Error | [BUG-018](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/BUG-018-bidx-unsupported-operator-sql-plaintext-leak.md) |
| `[BUG-019]` | `@katlux/providers` | Remove In-House SQL Generator from `rewriteEncryptedFilters` (No ORM Standard) | [BUG-019](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/BUG-019-sql-rewriter-or-nand-nor-flattening.md) |
| `[BUG-020]` | `@katlux/providers` | Field-Level Encryption Cache Hit Yields Empty Table on Subsequent Renders | [BUG-020](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/BUG-020-field-encryption-cache-hit-empty-table.md) |
| `[BUG-021]` | `@katlux/providers`, `@katlux/toolkit` | API Client Provider Virtual Scroll Fails on Page 2 and Server Provider Desync | [BUG-021](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/BUG-021-api-provider-virtual-scroll-page2-and-server-desync.md) |
| `[TASK-029]` | `@katlux/providers` | Epic: Rogue-Admin Hardening & Cryptographic Defenses (Security Audit Feedback) | [TASK-029](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-029-rogue-admin-crypto-hardening-epic.md) |
| ↳ `[TASK-029-1]` | `@katlux/providers` | Context-Bound AEAD & Dynamic AAD Extensions (`aadFields`, `aad` callback) | [TASK-029-1](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-029-1-aad-context-binding-extensions.md) |
| ↳ `[TASK-029-2]` | `@katlux/providers` | Strict Decryption Mode, Algorithm Whitelisting & Per-Field Error Reporting | [TASK-029-2](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-029-2-strict-decryption-algorithm-whitelisting.md) |
| ↳ `[TASK-029-3]` | `@katlux/providers` | Built-in Keyring & Multi-Key Rotation Manager (`keys`, `activeKid`, `allowedKids`) | [TASK-029-3](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-029-3-builtin-keyring-key-rotation.md) |
| ↳ `[TASK-029-4]` | `@katlux/providers` | Atomic Account Key Re-wrapping Helper (`CKeyManager.rewrapAccountKeyForUser`) | [TASK-029-4](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-029-4-atomic-account-key-rewrapping.md) |
| ↳ `[TASK-029-5]` | `@katlux/providers` | Signing Helpers, Canonical JSON (JCS) & Access Grant Verification | [TASK-029-5](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-029-5-signing-helpers-canonical-json-grants.md) |
| ↳ `[TASK-029-6]` | `@katlux/providers` | Domain-Separated Key Derivation Helper (`deriveAuthAndEncryptionKeys`) | [TASK-029-6](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-029-6-domain-separated-key-derivation.md) |
| `[TASK-030]` | `@katlux/providers` | Cryptographic Key Management, Field-Level Ciphers & Pre-Encrypted Provider Ingestion | [TASK-030](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-030-key-management-field-encryption-preencrypted-provider-ingest.md) |
| `[TASK-036]` | `@katlux/providers` | Web Streams Chunked AEAD Encryption for Large Payloads | [TASK-036](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-036-web-streams-chunked-aead-encryption.md) |
| `[TASK-037]` | `@katlux/providers` | Master Passphrase Re-Keying & Asymmetric Keypair Lifecycle Pipeline | [TASK-037](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-037-passphrase-rekeying-and-keypair-lifecycle.md) |
| `[TASK-038]` | `@katlux/providers` | Cryptographic Key Pinning Store (TOFU) & Reset Attestation Protocol | [TASK-038](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-038-cryptographic-key-pinning-and-attestations.md) |
| `[TASK-039]` | `@katlux/providers` | Multi-KID Blind Index Search & Query Resolution | [TASK-039](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-039-multi-kid-blind-index-search-and-resolution.md) |
| `[TASK-044]` | `@katlux/providers` | Pluggable Batch Re-Encryption & Key Migration Orchestrator | [TASK-044](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-044-batch-reencryption-migration-orchestrator.md) |
| `[DEBT-016]` | Skills, MCP, Showcase, Providers, Toolkit | Strict Type Safety: Eliminate `any` and `unknown` for AI Token Efficiency & Zero-Drift Contracts | [DEBT-016](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/DEBT-016-strict-typesafety-eliminate-any-unknown.md) |
| `[TASK-045]` | `@katlux/mcp`, `@katlux/providers` | MCP Type Server & Domain-Atomic Types Refactoring (`katlux_get_type`) | [TASK-045](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-045-mcp-get-type-server.md) |
| `[TASK-046]` | `@katlux/mcp` | Decomposed & Modular Scaffolding MCP Suite (Components, Providers, Patterns) | [TASK-046](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-046-modular-scaffolding-mcp.md) |
| `[TASK-047]` | `@katlux/mcp` | Batch Tool Invocation & Array Input for Extreme AI Token Efficiency | [TASK-047](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-047-batch-mcp-tools.md) |
| `[TASK-048]` | `@katlux/toolkit`, `@katlux/mcp` | Strictly-Typed `keyof T` Polymorphic Column & Form Shorthand Overloads (`defineColumns`) | [TASK-048](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-048-keyof-t-shorthand-overloads.md) |
| `[TASK-049]` | `@katlux/mcp` | Scaffolding Density Modes (`minimal` vs `full`) for Maximum Token Pruning | [TASK-049](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-049-scaffolding-density-modes.md) |
| `[TASK-050]` | `@katlux/toolkit`, `@katlux/providers`, `@katlux/mcp` | Zero-Import Nuxt Auto-Registration for Providers & Enums (`@katlux/providers`) | [TASK-050](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-050-zero-import-nuxt-auto-registration.md) |
| `[TASK-051]` | `@katlux/toolkit`, `@katlux/mcp`, `apps/showcase` | AI-Condensed Typechecker & Diagnostic Script (`npm run ai:check`) for Monorepo & Katlux Ecosystem | [TASK-051](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-051-ai-condensed-typechecker.md) |
| `[TASK-052]` | `@katlux/mcp` | Polymorphic Tool Consolidation (`katlux_query`) to Stop Passive System-Prompt Drain | [TASK-052](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-052-polymorphic-tool-consolidation.md) |
| `[TASK-053]` | `Scripts / Build / Workspace` | AI Token Efficiency: Ultra-Compact Test Runner (`ai:test`), Git-Delta Testing & Build Optimization | [TASK-053](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-053-ai-compact-test-runner-and-build-optimization.md) |
| `[TASK-054]` | `@katlux/providers` | Client-Side DataProviders: Sequential Batch Ingestion via Standard Pagination Protocol | [TASK-054](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-054-clientside-dataproviders-batch-ingestion.md) |




