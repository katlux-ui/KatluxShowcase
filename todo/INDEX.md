# Katlux Task & Engineering Index

> **AI Agent Notice**: This file is the single master registry. Do **not** read archive directories or past milestone files unless specifically asked. To work on an item, read **only** its linked atomic task spec file in `todo/tasks/`.

---

## 1. Active Feature Backlog

| ID | Priority | Target Milestone | Component / Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `[TASK-004]` | `P2` | `v0.2.0-beta` | `@katlux/toolkit` | KDatePicker Range Selection Mode | [TASK-004](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-004-datepicker-range-mode.md) |
| `[TASK-020]` | `P2` | `v0.2.0-beta` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Column Sorting UI (`allowSortButtons`) | [TASK-020](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-020-datatable-column-sorting-ui.md) |
| `[TASK-021]` | `P2` | `v0.2.0-beta` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Responsive Card Mode | [TASK-021](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-021-datatable-mobile-card-layout.md) |
| `[TASK-022]` | `P2` | `v0.2.0-beta` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Master-Detail & Expandable Rows | [TASK-022](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-022-datatable-expandable-row-details.md) |
| `[TASK-008]` | `P2` | `v0.2.0-beta` | `@katlux/presets`, `@katlux/showcase` | Preset Visual Playground & Live Token Export | [TASK-008](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-008-preset-visual-playground.md) |
| `[TASK-029]` | `P1` | `v0.2.0-beta` | `@katlux/providers` | Epic: Rogue-Admin Hardening & Cryptographic Defenses (Security Audit Feedback) | [TASK-029](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-029-rogue-admin-crypto-hardening-epic.md) |
| ↳ `[TASK-029-1]` | `P1` | `v0.2.0-beta` | `@katlux/providers` | Context-Bound AEAD & Dynamic AAD Extensions (`aadFields`, `aad` callback) | [TASK-029-1](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-029-1-aad-context-binding-extensions.md) |
| ↳ `[TASK-029-2]` | `P1` | `v0.2.0-beta` | `@katlux/providers` | Strict Decryption Mode, Algorithm Whitelisting & Per-Field Error Reporting | [TASK-029-2](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-029-2-strict-decryption-algorithm-whitelisting.md) |
| ↳ `[TASK-029-3]` | `P2` | `v0.2.0-beta` | `@katlux/providers` | Built-in Keyring & Multi-Key Rotation Manager (`keys`, `activeKid`, `allowedKids`) | [TASK-029-3](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-029-3-builtin-keyring-key-rotation.md) |
| ↳ `[TASK-029-4]` | `P2` | `v0.2.0-beta` | `@katlux/providers` | Atomic Account Key Re-wrapping Helper (`CKeyManager.rewrapAccountKeyForUser`) | [TASK-029-4](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-029-4-atomic-account-key-rewrapping.md) |
| ↳ `[TASK-029-5]` | `P3` | `v0.2.0-beta` | `@katlux/providers` | Signing Helpers, Canonical JSON (JCS) & Access Grant Verification | [TASK-029-5](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-029-5-signing-helpers-canonical-json-grants.md) |
| ↳ `[TASK-029-6]` | `P3` | `v0.2.0-beta` | `@katlux/providers` | Domain-Separated Key Derivation Helper (`deriveAuthAndEncryptionKeys`) | [TASK-029-6](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-029-6-domain-separated-key-derivation.md) |
| `[TASK-011]` | `P1` | `v0.3.0` | `@katlux/toolkit`, `@katlux/presets` | Investigation: Standalone Vue 3 Support (No Nuxt) | [TASK-011](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-011-standalone-vue3-support.md) |
| `[TASK-006]` | `P2` | `v1.0.0-GA` | `@katlux/providers` | WebSocket / SSE Real-time Reactive Provider | [TASK-006](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-006-websocket-sse-reactive-provider.md) |
| `[TASK-013]` | `P2` | `v1.0.0-GA` | `@katlux/providers` | Server-Side Distributed Cache Integrations | [TASK-013](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-013-distributed-cache-integrations.md) |
| `[RFC-001]` | `P2` | `v1.0.0-GA` | `@katlux/providers` | Encrypted Field Filtering & Search Architecture | [RFC-001](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/RFC-001-encrypted-search-and-filtering.md) |

---

## 2. Active Bugs & Defects

*(No active bugs currently pending)*

---

## 3. Active Technical Debt

*(No active technical debt items currently pending)*

---

## 4. Cold Storage & Archives

> **Archive Registry**: For full indexed catalogs of completed tasks, resolved bugs, technical debt items, and milestone release manifests, see the [Archive Master Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/INDEX.md).

- **Archive Master Index**: [`todo/archive/INDEX.md`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/INDEX.md)
- **Milestone Release Archives**:
  - [v0.2.0-beta WIP Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.2.0-beta/INDEX.md) (with 1 closed spec in [`todo/archive/v0.2.0-beta/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.2.0-beta/tasks/))
  - [v0.2.0-alpha Release Manifest & Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.2.0-alpha/INDEX.md) (with 65 closed specs in [`todo/archive/v0.2.0-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.2.0-alpha/tasks/))
  - [v0.1.1-alpha Release Manifest & Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.1.1-alpha/INDEX.md) (with 4 closed specs in [`todo/archive/v0.1.1-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.1.1-alpha/tasks/))
