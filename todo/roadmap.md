# Katlux Engineering Roadmap

This document outlines the strategic roadmap and milestone releases for the Katlux ecosystem.

---

## Release Milestones Summary

```mermaid
gantt
    title Katlux Release Milestones
    dateFormat  YYYY-MM-DD
    section Milestones
    v0.1.1-alpha (Current)          :done, milestone_alpha, 2026-08-01, 2026-09-10
    v0.2.0-beta (Virtualization & A11y) :active, milestone_beta, 2026-09-11, 2026-11-15
    v1.0.0-GA (Production Launch)     :milestone_ga, 2026-11-16, 2027-01-30
```

---

## 🚀 Milestone v0.1.1-alpha (Current - Complete)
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

## 🎯 Milestone v0.2.0-beta (Target: Q4 2026)
*Goal: Deep virtualization, accessibility compliance, and automated BDD test harness.*

- [x] **KTreeView, KTree & KTreePicker Virtual Scrolling (`[TASK-001]`)**:
  - High-performance virtualized flat-index projection for nested trees with 50,000+ nodes across tree tables, standalone trees, and tree comboboxes.
- [x] **KDatatable Sticky Headers & Virtual Grid Mode (`[TASK-002]`)**:
  - Virtual row and grid rendering across all paginated components (KDatatable, KDataIterator, KProductList, KTreeView, KTree, KTreePicker).
- [x] **Accessibility (A11y) WCAG 2.1 AA Compliance (`[TASK-003]`)**:
  - Full WAI-ARIA keyboard navigation (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Escape`, `Enter`) across all inputs, comboboxes, and modals.
  - Screen reader announcements (`aria-live`, `aria-expanded`, `aria-haspopup`).
- [x] **Automated BDD Test Runner**:
  - Integrated Playwright-BDD automatically executing all `.feature` Gherkin specifications against the live showcase in CI/CD pipeline (`npm run test:bdd`).
- [ ] **DatePicker Range Selection Mode (`[TASK-004]`)**:
  - Dual date picker with range highlighting and preset quick-picks (e.g. "Last 7 days", "This month").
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

## 🌟 Milestone v1.0.0-GA (General Availability - Target: Q1 2027)
*Goal: Enterprise-ready production release, zero technical debt, comprehensive presets & design systems, and official npm distribution.*

- [x] **Complete Multi-Preset Styling Library (`[TASK-017]`)**:
  - Built-in Default (Enterprise clean), `@katlux/preset-modern` (SaaS rounded/elevated), and `@katlux/preset-dark` presets, plus `create-preset` CLI scaffolding for custom consumer presets.
  - 100% tokenized CSS Custom Properties with zero style leakage across priority cascade.
- [ ] **Enterprise Data Provider & Distributed Cache Extensions (`[TASK-013]`)**:
  - Redis, Key-Value database, and Nitro `unstorage` drivers for horizontal multi-node scaling across stateless/clustered deployments.
  - GraphQL provider adapter.
  - WebSocket / Server-Sent Events (SSE) live reactive query synchronization.
- [ ] **100% Automated Unit & Integration Coverage**:
  - Comprehensive coverage across `@katlux/toolkit`, `@katlux/providers`, and `@katlux/presets`.
- [ ] **NPM Publishing CI/CD Pipeline**:
  - Automated semantic versioning, conventional changelog generation, and provenance attestations.
