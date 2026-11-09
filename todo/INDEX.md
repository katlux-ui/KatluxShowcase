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
| ~~[TASK-033]~~ | ~~P2~~ | ~~v0.3.0-alpha~~ | ~~@katlux/toolkit, @katlux/presets, @katlux/showcase~~ | ~~Katlux Brand Identity: Custom Logo, Favicon, & Theme Integration~~ *(CLOSED)* | [TASK-033](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-033-katlux-logo-and-favicon.md) |
| `[TASK-006]` | `P2` | `v0.4.0-alpha` | `@katlux/providers` | WebSocket / SSE Real-time Reactive Provider | [TASK-006](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-006-websocket-sse-reactive-provider.md) |
| `[TASK-013]` | `P2` | `v0.4.0-alpha` | `@katlux/providers` | Server-Side Distributed Cache Integrations | [TASK-013](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-013-distributed-cache-integrations.md) |

---

## 2. Active Bugs & Defects

| ID | Priority | Target Milestone | Component / Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ~~[BUG-048]~~ | ~~P0~~ | ~~v0.4.0-alpha~~ | ~~@katlux/providers~~ | ~~`rewriteEncryptedFilters`: Shorthand Compound Filter Bypass (`{ or: [...] }`) & Compound Key-Value Leaf Operator Bug~~ *(CLOSED)* | [BUG-048](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-048-rewrite-encrypted-filters-shorthand-and-compound-leaf-operator.md) |
| ~~[BUG-049]~~ | ~~P0~~ | ~~v0.4.0-alpha~~ | ~~@katlux/toolkit`, `@katlux/providers~~ | ~~`useVirtualDataset`: Fetch & Decrypt Visible Window Slices via Side Channel Without Mutating `dp.currentPage`~~ *(CLOSED)* | [BUG-049](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-049-virtual-dataset-side-channel-page-windowing-without-mutating-current-page.md) |
| ~~[BUG-050]~~ | ~~P0~~ | ~~v0.4.0-alpha~~ | ~~@katlux/providers`, `@katlux/toolkit~~ | ~~Virtual Scroll with Paginated `CAPIFlatClientDataProvider` & Server Providers Fails to Accumulate Page 2+ in `KDatatable`~~ *(CLOSED)* | [BUG-050](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-050-virtual-scroll-paginated-api-and-server-provider-accumulation.md) |
| ~~[BUG-051]~~ | ~~P1~~ | ~~v0.4.0-alpha~~ | ~~@katlux/toolkit`, `@katlux/mcp~~ | ~~Supply Chain & Repo Hygiene: Default `autoAiReference` to `false` in Nuxt Module & Pin `@katlux/mcp` Version in CLI~~ *(CLOSED)* | [BUG-051](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-051-nuxt-module-auto-ai-reference-default-opt-in-and-mcp-version-pinning.md) |
| ~~[BUG-052]~~ | ~~P1~~ | ~~v0.4.0-alpha~~ | ~~@katlux/providers~~ | ~~`RequestProvider` & `AEncryptionProvider`: Request Context AAD Query Mismatch on Cache Write and Strict Decrypt Binding~~ *(CLOSED)* | [BUG-052](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-052-request-context-aad-query-mismatch-and-strict-decrypt-binding.md) |
| ~~[BUG-053]~~ | ~~P1~~ | ~~v0.4.0-alpha~~ | ~~@katlux/providers~~ | ~~`reencryptDataset` / `reencryptBatch`: Default Field AAD Fallback, Legacy Source KDF Resolution, Per-Row Salt Generation & Trigram Re-Indexing~~ *(CLOSED)* | [BUG-053](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-053-reencrypt-dataset-default-field-aad-legacy-kdf-and-trigram-reindexing.md) |
| ~~[BUG-054]~~ | ~~P1~~ | ~~v0.4.0-alpha~~ | ~~@katlux/providers~~ | ~~Searchable Encryption: Blind Index Passphrase KDF Hardening, Key Isolation Guard, and `CSearchIndex` Domain Separation Bugs~~ *(CLOSED)* | [BUG-054](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-054-blind-index-hmac-key-isolation-and-passphrase-kdf-hardening.md) |
| ~~[BUG-055]~~ | ~~P1~~ | ~~v0.4.0-alpha~~ | ~~@katlux/providers, @katlux/showcase~~ | ~~Encrypted Search Verification: Post-Pagination `verifyDecryptedRows` Under-Fills Pages & Missing Verification in `CTreeClientDataProvider` and Showcase API~~ *(CLOSED)* | [BUG-055](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-055-client-encrypted-search-post-pagination-verification-and-tree-provider.md) |
| ~~[BUG-056]~~ | ~~P1~~ | ~~v0.4.0-alpha~~ | ~~@katlux/providers~~ | ~~Encrypted Filter Semantics: Scalar `in` Operator Divergence, Multi-Alphabet Unicode Normalization, and Unwired `INormalizeOptions`~~ *(CLOSED)* | [BUG-056](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-056-encrypted-filter-normalization-options-and-in-operator-semantics.md) |
| ~~[BUG-057]~~ | ~~P2~~ | ~~v0.4.0-alpha~~ | ~~@katlux/providers~~ | ~~Core Encryption Minors: Default Key Extractability, `CWebCryptoAESCBCProvider` `kid`/`allowedKids` Enforcement, and Stream Cipher String Key KDF~~ *(CLOSED)* | [BUG-057](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-057-core-crypto-minors-key-extractability-cbc-kid-and-stream-cipher-kdf.md) |
| ~~[BUG-058]~~ | ~~P1~~ | ~~v0.4.0-alpha~~ | ~~@katlux/providers~~ | ~~Client Data Provider Encrypted Sorting, `decryptedCache` Consumption, and Unpaged `_rowMap` Invariant~~ *(CLOSED)* | [BUG-058](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-058-client-provider-encrypted-sorting-decrypted-cache-and-rowmap-invariant.md) |
| ~~[BUG-059]~~ | ~~P1~~ | ~~v0.4.0-alpha~~ | ~~@katlux/providers, @katlux/block-charts~~ | ~~`CAPIFlatServerDataProvider` Double Decryption in `strict: true` Mode, SSR Cache Key Isolation, and `useChartData` Server Provider Support~~ *(CLOSED)* | [BUG-059](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-059-api-server-provider-strict-double-decrypt-and-ssr-cache-isolation.md) |
| ~~[BUG-060]~~ | ~~P1~~ | ~~v0.4.0-alpha~~ | ~~@katlux/toolkit~~ | ~~Toolkit Selection Scope & Reactivity Gaps (`useVirtualDataset` Filtered `isAllSelected`, Non-Reactive `dataProvider.fields`, and `KTree` Virtual Encrypted Nodes)~~ *(CLOSED)* | [BUG-060](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-060-toolkit-selection-scope-reactive-fields-and-ktree-virtual-decryption.md) |
| ~~[BUG-061]~~ | ~~P2~~ | ~~v0.4.0-alpha~~ | ~~@katlux/toolkit, @katlux/preset-modern, @katlux/preset-dark~~ | ~~Toolkit Virtual Scroll Dynamic `itemHeight`, Sticky Header Offset, `KDataIterator` `gap` Prop, Preset `sideEffects`, and `KGantt` SSR Hydration~~ *(CLOSED)* | [BUG-061](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/BUG-061-toolkit-virtual-itemheight-function-iterator-gap-and-gantt-ssr-now.md) |

---

## 3. Active Technical Debt

| ID | Priority | Target Milestone | Component / Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ~~[DEBT-033]~~ | ~~P1~~ | ~~v0.4.0-alpha~~ | ~~root (release tooling)~~ | ~~Release Script (`publish.mjs`) Per-Package OTP Refresh, Atomic Rollback, and Dist-Tag Alignment~~ *(CLOSED)* | [DEBT-033](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-033-publish-script-atomic-rollback-prebuild-otp-and-dist-tag-sync.md) |
| ~~[DEBT-034]~~ | ~~P2~~ | ~~v0.4.0-alpha~~ | ~~tests/bdd~~ | ~~BDD Step Definitions Silent No-Op `When` Guards and Fallback `Then` Locators~~ *(CLOSED)* | [DEBT-034](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-034-bdd-step-definitions-silent-when-guards-and-fallback-locators.md) |
| ~~[DEBT-035]~~ | ~~P2~~ | ~~v0.4.0-alpha~~ | ~~@katlux/providers~~ | ~~Modularize `CKeyManager` into Domain-Specific Submodules with Backward-Compatible Facade~~ *(CLOSED)* | [DEBT-035](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/DEBT-035-modularize-ckeymanager-domain-submodules-and-facade.md) |

---

## 4. Cold Storage & Archives

> **Archive Registry**: For full indexed catalogs of completed tasks, resolved bugs, technical debt items, and milestone release manifests, see the [Archive Master Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/INDEX.md).

- **Archive Master Index**: [`todo/archive/INDEX.md`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/INDEX.md)
- **Milestone Release Archives**:
  - [v0.4.0-alpha WIP Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.4.0-alpha/INDEX.md) (with 26 closed specs in [`todo/archive/v0.4.0-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.4.0-alpha/tasks/))
  - [v0.3.0-alpha WIP Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/INDEX.md) (with 60 closed specs in [`todo/archive/v0.3.0-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/))
  - [v0.2.0-alpha Release Manifest & Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.2.0-alpha/INDEX.md) (with 65 closed specs in [`todo/archive/v0.2.0-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.2.0-alpha/tasks/))
  - [v0.1.1-alpha Release Manifest & Task Index](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.1.1-alpha/INDEX.md) (with 4 closed specs in [`todo/archive/v0.1.1-alpha/tasks/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.1.1-alpha/tasks/))
