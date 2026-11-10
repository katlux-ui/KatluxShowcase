# Katlux Engineering Roadmap

This document outlines the strategic roadmap and milestone releases for the Katlux ecosystem.

---

## Release Milestones Summary

```mermaid
gantt
    title Katlux Alpha Release Milestones
    dateFormat  YYYY-MM-DD
    section Milestones
    v0.1.1-alpha (Core Stabilization)         :done, milestone_alpha1, 2026-08-01, 2026-09-09
    v0.2.0-alpha (Virtualization & Security)  :done, milestone_alpha2, 2026-09-10, 2026-10-06
    v0.3.0-alpha (Rogue-Admin & Streaming)   :active, milestone_alpha3, 2026-10-07, 2026-11-30
    v0.4.0-alpha (Encrypted Search & Nitro)  :milestone_alpha4, 2026-12-01, 2027-01-31
```

---

## 🚀 Milestone v0.1.1-alpha (Shipped)
*Goal: Core ecosystem primitives, virtualized combobox, living BDD documentation, and industry-standard task management.*

- [x] **KCombobox Virtual Scrolling & Virtual Pagination**:
  - Virtual windowing container in KCombobox dropdown rendering only visible slice (~15-20 nodes).
  - Infinite scroll threshold triggering provider `fetchPage()`.
  - Strict compliance with `dataProvider.pageSize` (no redundant `pageSize` prop on component).
  - 100% test suite pass (18/18 combobox unit tests passing).
- [x] **Living Gherkin BDD Documentation (`docs/`)**:
  - Full BDD specifications (`.feature` files) mapping all showcase pages.
  - Form inputs, selection controls, datatables, hierarchical trees, layout containers, blocks, providers, and presets.
- [x] **Industry-Standard Task Tracking System (`todo/`)**:
  - Agile Git-based repository task workflow with priority matrix (P0–P3).
  - Categorized backlog, technical debt tracker, and milestone archives.

---

## 🎯 Milestone v0.2.0-alpha (Shipped)
*Goal: Deep virtualization, accessibility compliance, SSR security guards, and monorepo stabilization.*

- [x] **KTreeView, KTree & KTreePicker Virtual Scrolling (`[TASK-001]`)**:
  - High-performance virtualized flat-index projection for nested trees with 50,000+ nodes across tree tables, standalone trees, and tree comboboxes.
- [x] **KDatatable Sticky Headers & Virtual Grid Mode (`[TASK-002]`)**:
  - Virtual row and grid rendering across all paginated components (KDatatable, KDataIterator, KProductList, KTreeView, KTree, KTreePicker).
- [x] **Accessibility (A11y) WCAG 2.1 AA Compliance (`[TASK-003]`)**:
  - Full WAI-ARIA keyboard navigation (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Escape`, `Enter`) across all inputs, comboboxes, and modals.
  - Screen reader announcements (`aria-live`, `aria-expanded`, `aria-haspopup`).
- [x] **Automated BDD Test Runner (`[TASK-009]`)**:
  - Integrated Playwright-BDD automatically executing all `.feature` Gherkin specifications against the live showcase in CI/CD pipeline (`npm run test:bdd`).
- [x] **Preset Scaffolding CLI & Unified Preset Architecture (`[TASK-017]`)**:
  - Official `@katlux/toolkit create-preset` scaffolding CLI, zero-copy cascading fallback, empty `components/` overrides folder, and complete 22-category design token catalog in comments.
- [x] **KToast Notification Queue & useToast Composable (`[TASK-005]`)**:
  - Global programmatic `useToast()` composable with helper shortcuts (`success`, `error`, `warning`, `info`, `primary`, `danger`, `default`).
  - Multi-position anchoring across 6 screen locations with clean stacking and smooth enter/leave animations.
  - Pause-on-hover countdown timers and zero-boilerplate auto-mounting via client plugin.
- [x] **Cache Architecture Separation & Browser Session (`[TASK-012]`, `[TASK-014]`)**:
  - Distinguish `ServerSessionCache` (server-only in-memory session cache for stateful Node.js) from `BrowserSessionCache` (client-side `sessionStorage` with SSR hydration).
  - Timerless lazy eviction and bounded memory thresholds on server-side caches (`MAX_ENTRIES = 10000`).
- [x] **Client-Side & In-Flight Payload Encryption with SSR Security Guards (`[TASK-018]`, `[TASK-019]`)**:
  - Multi-algorithm cryptographic subsystem (Web Crypto AES-GCM / AES-CBC and Node.js Crypto) with PBKDF2 key derivation.
  - Multi-user envelope pattern separating `userSalt` from `serverSecret` to eliminate cross-tenant key sharing.
  - Strict SSR security guards (`CDisabledEncryptionProvider`) preventing unintended encryption operations on SSR.

---

## 🛡️ Milestone v0.3.0-alpha (Active / In-Progress)
*Goal: Rogue-admin cryptographic hardening, chunked streaming AEAD encryption, key rotation/re-keying pipelines, and advanced datatable capabilities.*

- [x] **Rogue-Admin Cryptographic Defenses Epic (`[TASK-029]`)**:
  - Context-Bound AEAD & Dynamic AAD (`aadFields`, `aad` callback) (`[TASK-029-1]`).
  - Strict Decryption Mode, Algorithm Whitelisting & Per-Field Error Reporting (`[TASK-029-2]`).
  - Built-in Keyring & Multi-Key Rotation Manager (`[TASK-029-3]`).
  - Atomic Account Key Re-wrapping Helper (`CKeyManager.rewrapAccountKeyForUser`) (`[TASK-029-4]`).
  - Canonical JSON (JCS) Signing & Access Grant Verification (`[TASK-029-5]`).
  - Domain-Separated Key Derivation (`deriveAuthAndEncryptionKeys`) (`[TASK-029-6]`).
- [x] **Pre-Encrypted Provider Ingestion & Key Management (`[TASK-030]`)**:
  - Support pre-encrypted datasets and direct field-level encryption transforms.
- [x] **KDatatable Select-All Flag Architecture (`[BUG-017]`)**:
  - Unselected rows array and inverse selection state management.
- [x] **Web Streams Chunked AEAD Encryption for Large Payloads (`[TASK-036]`)**:
  - Constant memory streaming encryption/decryption using standard `TransformStream` and `AES-GCM` chunk framing.
  - Domain-separated subkey derivation (`HKDF`), deterministic incremental IV counters, authenticated chunk length headers, and final chunk tagging.
- [x] **Master Passphrase Re-Keying & Asymmetric Keypair Lifecycle (`[TASK-037]`)**:
  - Zero-touch re-wrapping of account master key under a new user password without re-encrypting ciphertext payload records.
- [x] **Cryptographic Key Pinning Store (TOFU) & Reset Attestation Protocol (`[TASK-038]`)**:
  - Client-side Trust-On-First-Use key verification against rogue admin injection.
- [x] **Multi-KID Blind Index Search & Query Resolution (`[TASK-039]`)**:
  - HMAC-SHA256 blind indexing across multi-key rotation lifecycles, active/search-only candidate generation, abstract `in`/`notIn` query rewriting, and dialect formatting.
- [x] **Pluggable Batch Re-Encryption & Key Migration Orchestrator (`[TASK-044]`)**:
  - Engine-agnostic streaming batch migrator for bulk database records, memory-bounded pagination, optimistic concurrency protection, and blind index synchronization.
- [ ] **KDatePicker Range Selection Mode (`[TASK-004]`)**:
  - Dual date picker with range highlighting and preset quick-picks.
- [ ] **KDatatable Column Sorting UI & Mobile View Modes (`[TASK-020]`, `[TASK-021]`, `[TASK-022]`)**:
  - Accessible column sort buttons, mobile card layouts, and expandable master-detail rows.
- [ ] **Katlux Brand Identity: Custom Logo & Favicon (`[TASK-033]`)**:
  - High-res vector branding, light/dark responsive SVG icons, and Nuxt app favicon assets.

---

## 🔮 Milestone v0.4.0-alpha (Planned)
*Goal: Advanced distributed caching, query middleware, encrypted search filtering, and real-time reactive providers.*

- [ ] **Encrypted Field Filtering & Search Architecture (`[RFC-001]`)**:
  - Secure search over encrypted fields without server-side decryption.
- [ ] **Encrypted Range Queries & Shadow Bucketing (`[TASK-031]`)**:
  - Order-revealing / bucketing mechanisms for range queries.
- [ ] **Server Data Providers Encrypted Query Middleware (`[TASK-032]`)**:
  - Transparent server-side encryption adapter integration for REST and flat endpoints.
- [ ] **Distributed Cache Integrations (`[TASK-013]`)**:
  - Redis and Nitro `unstorage` drivers for horizontal multi-node scaling across stateless/clustered deployments.
- [ ] **WebSocket / SSE Real-Time Reactive Provider (`[TASK-006]`)**:
  - Live reactive query synchronization and event push streams.
