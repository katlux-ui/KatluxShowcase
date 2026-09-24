# Katlux Engineering Backlog

This backlog contains prioritized, actionable development tasks. Tasks are categorized by functional domain and tagged with priority (`P0` to `P3`) and target milestones.

---

## Monorepo Versioning & Umbrella Milestone Model
- **Umbrella Platform Milestones (`vX.Y.Z-alpha / beta / latest`)**: Milestones in this directory (e.g. `v0.2.0-alpha`, `v0.3.0-alpha`, `v1.0.0`) represent coordinated platform release waves and development sprints. Backlog tasks tag the platform milestone regardless of which package they touch.
- **Independent Package Lifecycles**: Packages in `packages/*` maintain independent semantic versions and release stages (`alpha`, `beta`, `rc`, `latest`). Adding a new preset or retiring an old block does not force version bumps across unrelated packages.
- **Publishing & Releases**: Releases are executed selectively using `npm run release` (`publish.mjs`) or `npm run release:dry` for dry-run simulation, which allows picking specific packages, choosing release channels, and auto-calculating or overriding next versions.
- **Milestone Completion Archive**: When closing a milestone into `todo/completed/milestone-<version>.md`, a **Shipment Manifest** documents the exact package versions released during that wave.

---

## Quick Navigation
- [Component Enhancements (@katlux/toolkit)](#1-component-enhancements-katluxtoolkit)
- [Providers & Caching (@katlux/providers)](#2-providers--caching-katluxproviders)
- [Presets & Styling (@katlux/presets, @katlux/toolkit)](#3-presets--styling-katluxpresets-katluxtoolkit)
- [Developer Experience & Showcase (@katlux/showcase)](#4-developer-experience--showcase)
- [Architecture & Framework Independence](#5-architecture--framework-independence)

---

## 1. Component Enhancements (`@katlux/toolkit`)

### [TASK-004] KDatePicker Range Selection Mode
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-alpha`
- **Component / Package**: `@katlux/toolkit` / `KDatePicker`, `KCalendar`
- **Assignee**: Unassigned
- **Description**:
  Allow users to select a start date and an end date with visual span highlighting between the two selected dates.
- **Acceptance Criteria**:
  - [ ] Add `range: boolean` prop to `KDatePicker`.
  - [ ] Emits array of two dates `[startDate, endDate]`.
  - [ ] Highlight range track in calendar popup with CSS tokens `--calendar-range-bg`.
  - [ ] Quick-select presets: "Today", "Yesterday", "Last 7 Days", "Last 30 Days", "This Month".
- **Verification**:
  - Showcase page: `/components/datepicker`

---

## 2. Providers & Caching (`@katlux/providers`)

### [TASK-006] WebSocket / SSE Real-time Reactive Provider
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v1.0.0-GA`
- **Component / Package**: `@katlux/providers`
- **Assignee**: Unassigned
- **Description**:
  Create a real-time data provider adapter that listens to Server-Sent Events (SSE) or a WebSocket stream and automatically dispatches granular updates (inserts, updates, deletes) into the existing cached dataset.
- **Acceptance Criteria**:
  - [ ] Extends `ADataProvider`.
  - [ ] Subscribes to events and reactively modifies the in-memory or indexedDB cache.
  - [ ] Connected datatables or lists update live without full page refresh.
- **Verification**:
  - Showcase page: `/providers/data`


---

### [TASK-013] Server-Side Distributed Cache Integrations (Redis, Key-Value DB, Nitro Unstorage)
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v1.0.0-GA`
- **Component / Package**: `@katlux/providers` / Cache
- **Assignee**: Unassigned
- **Description**:
  Investigate and implement adapters for popular industry-standard distributed cache engines to enable horizontal scaling across stateless containers and serverless clusters:
  - **Redis / Dragonfly**: Subclass `ACacheProvider` with Redis driver (e.g. `ioredis` or HTTP-based Upstash Redis for serverless/Cloudflare Workers).
  - **Database Key-Value Store**: Generic SQL/NoSQL table driver (PostgreSQL, MySQL, SQLite, MongoDB) or ORM adapter (Prisma/Drizzle/Kysely).
  - **Nitro Unstorage Integration**: Native bridge connecting Katlux `ACacheProvider` to Nuxt Nitro's built-in `unstorage` drivers (filesystem, memory, redis, cloudflare-kv, vercel-kv, http).
- **Acceptance Criteria**:
  - [ ] Research and document API ergonomics and connection pooling for distributed cache providers.
  - [ ] Implement `CRedisCache` with TTL, prefix namespaces, and graceful fallback on connection drop.
  - [ ] Implement `CUnstorageCache` mapping to Nitro storage mount points (`useStorage()`).
  - [ ] Verify multi-node cache coherence without process-local state.
- **Verification**:
  - Integration test suite with Redis testcontainer or mock server.

---

### [TASK-018] Client-Side & In-Flight Payload Encryption / Decryption with SSR Security Guards
- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-alpha`
- **Component / Package**: `@katlux/providers` (`RequestProvider`, `AAPIDataProvider`, `CAPIFlatClientDataProvider`, `CAPITreeClientDataProvider`, `EncryptionProvider`)
- **Assignee**: AI Agent
- **Description**:
  Provide an End-to-End (E2E) encryption and decryption pipeline within `@katlux/providers` specifically designed to **prevent GDPR violations on data leaks from the database** (e.g. database breaches, SQL dumps, server storage snooping) by keeping sensitive values encrypted at rest and in transit.

  #### Core Threat Model & Architectural Principles:
  - **End-to-End (E2E) in Browser**: All encryption and decryption takes place exclusively in the browser on the client side.
  - **Key & Memory Expectations**:
    - Key presence in the browser is normal and expected in E2E encryption, as the data belongs to the client user.
    - Data residing unencrypted in client-side memory during active user sessions is normal and accepted.
  - **Zero Hardcoded or Empty Keys**: Keys must always be supplied dynamically by an external system (auth context, user session, KMS). Empty or undefined keys must immediately throw a clear, descriptive exception.
  - **Strict Two-Way Lossless Integrity**: All encryption must be strictly two-way; plaintext must be restored with exact data types and fidelity after decryption.
  - **Server-Side DoS Protection**: The provider is not vulnerable to server DoS attacks because cryptographic operations run on the client. Decryption during Server-Side Rendering (SSR) is rare (SEO data is public anyway). If developers are cautious, they can disable SSR for sensitive requests entirely via configuration.
  - **SSR Security Guard (`decryptOnSSR`)**:
    - By default, server-side SSR execution will not decrypt data into server memory, logs, or SSR transfer payloads.
    - Decryption during SSR is only permitted if the developer explicitly enables it via parameter (`decryptOnSSR: true`).
  - **Cache Pipeline Encryption**:
    - If a request is cached, **encryption must always occur before writing to cache**.
    - **Decryption must always occur after retrieving data from cache** (on client-side, or SSR if explicitly permitted).
    - Cache providers (LocalStorage, IndexedDB, Memory, Redis) must never store sensitive data in plaintext.
  - **Granular Value-Level Encryption (Not Full JSON)**:
    - When a request uses encryption, **encrypt the values of the data fields—not the entire JSON envelope**.
    - The JSON structure and property keys remain intact so backend servers can parse the JSON schema, extract column names, and perform database upserts/queries.
  - **Lazy Page-Level Decryption in DataProviders**:
    - When DataProviders retrieve tabular or tree datasets, decrypt only the rows and cells for the **active visible page**, not the entire dataset.
    - API DataProviders delegate encryption/decryption to `RequestProvider`'s encryption provider.
  - **Strict Field Whitelist (`fields?: string[]`)**:
    - Developers specify exactly which sensitive fields (e.g. `['name', 'surname']`) to encrypt.
    - No blacklists and no hardcoded identity key guessing: any field omitted from `fields` (such as `id`, `uuid`, `userId`, `tenantId`, etc.) naturally remains in plaintext, preserving database queries (`WHERE id = ?`), joins, upserts, and mutations.
    - Retains ciphertext in DataProvider `allData` in memory; only decrypts the active slice (`pageData`) upon page load/render (`loadPageData()`).
  - **Multi-User Multi-Tenant Envelope Encryption (Hierarchical Key Architecture)**:
    - *"To securely allow User A to insert and User B to view under the same Account, you use Envelope Encryption (Hierarchical Key Architecture)."*
	  - **Account Data Encryption Key (ADEK)**: A symmetric AES-256 key unique to each account/tenant used for table and field-level encryption.
	  - **Key Encryption Key (KEK) / User Key Wrapping**: The Account ADEK is wrapped with each authorized user's public key (RSA-OAEP or ECDH) or unwrapped via an external KMS master key tied to the account's role map.
	  - **Zero Plaintext Keys in Database**: Neither the ADEK nor user private keys reside unencrypted in the database, preventing complete data exposure during database leaks/dumps.
	  - **Cross-User Sharing**: User A inserts encrypted records with the Account ADEK; User B (with access granted in the role map) unwraps the ADEK using their own private key to decrypt and view records.
- **Acceptance Criteria**:
  - [x] Define `IEncryptionProvider` interface and `IProviderEncryptionOptions` in `@katlux/providers` types.
  - [x] Implement standard AES-GCM (Web Crypto API) encryption/decryption adapter with extensible cipher hooks.
  - [x] Refactor field/value encryption into a shared, reusable abstraction (eliminate cross-file duplication).
  - [x] Enforce value-level encryption preserving JSON object keys for database upsert compatibility.
  - [x] Implement lazy row- and cell-level page decryption in client DataProviders (`CAPIFlatClientDataProvider`, `CAPITreeClientDataProvider`).
  - [x] Strict fields whitelist (`fields?: string[]`) ensuring unlisted identity keys and metadata remain in plaintext without blacklists.
  - [x] Retain ciphertext in `allData`; only decrypt active `pageData` on active page load.
  - [x] Fix cache pipeline in `RequestProvider`: encrypt before `provider.set()`, decrypt after `provider.get()`.
  - [x] Disallow empty or missing keys with mandatory exception throwing; ensure zero hardcoded fallback keys.
  - [x] Enforce strict two-way roundtrip tests for value-level encryption and page-level slice decryption.
  - [x] Guard SSR execution with `decryptOnSSR` (default `false` or strictly opt-in).
  - [x] Update documentation and showcase examples reflecting the E2E GDPR database protection model.
- **Verification**:
  - Test command: `npm run test:unit`
  - Unit tests: `packages/katlux-providers/services/EncryptionProvider/*.spec.ts`, `RequestProvider/RequestProvider.encryption.spec.ts`, `DataProvider/dataProvider.encryption.spec.ts`

---

### [TASK-019] Encryption Subsystem Hardening & Multi-User Envelope Architecture
- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: `@katlux/providers` (`EncryptionProvider`, `RequestProvider`, `DataProvider`)
- **Assignee**: AI Agent
- **Description**:
  Execute the findings and optimizations identified in the comprehensive encryption subsystem evaluation:
  
  #### 1. Multi-User Multi-Tenant Envelope Encryption Utilities
  - "To securely allow User A to insert and User B to view under the same Account, you use Envelope Encryption (Hierarchical Key Architecture)."
  - Implement first-class helpers in `CKeyManager` / provider factories for:
    - Generating Account Data Encryption Keys (ADEK).
    - Wrapping and unwrapping ADEKs with user public/private key pairs (RSA-OAEP, ECDH).
    - Session-based ADEK injection into `CWebCryptoEncryptionProvider` for seamless table CRUD across authorized account members.
  - Add end-to-end integration tests modeling: User A creates account ADEK, wraps for User B, User A inserts encrypted record, User B unwraps ADEK and reads record.

  #### 2. Architectural DRY Refactoring
  - Move redundant array and object traversal loops from subclasses (`CWebCryptoEncryptionProvider`, `CWebCryptoAESCBCProvider`, `CECDHEncryptionProvider`, `CNodeCryptoEncryptionProvider`) into `AEncryptionProvider`. Use `ArrayBuffer.isView` for uniform TypedArray/Buffer handling across Node and browser.
  - Extract the duplicate ~20-line lazy page decryption block shared between `CAPIFlatClientDataProvider` and `CAPITreeClientDataProvider` into `AAPIDataProvider.decryptActivePageData()`.
  - Consolidate the 3 duplicate conditional decryption blocks in `RequestProvider.ts` into a single private helper: `decryptPayloadIfNeeded()`.
  - Remove redundant subclass method overrides (e.g. `decrypt()` in `CWebCryptoEncryptionProvider`).

  #### 3. Performance & Batch Decryption Optimizations
  - Hoist `warmupKey(options)` out of element-by-element loops in `AEncryptionProvider.encrypt` to warm up once per collection/array rather than $N$ times.
  - Implement batch key unwrapping for `CRSAEncryptionProvider` and `CECDHEncryptionProvider` to avoid repeating expensive asymmetric unwrap operations for every row in a table.

  #### 4. Security & Multi-Tenant Cache Hardening
  - Eliminate root entity property mutation (`result.wrappedKey`) in `CRSAEncryptionProvider`, keeping envelope metadata strictly contained in field payloads to prevent schema collisions.
  - Discontinue heuristic 24/44-character length checks in `CKeyManager.resolveSalt` in favor of explicit `base64:` prefixes or binary buffers.
  - Ensure `RequestProvider` encrypts plaintext API responses before writing to client cache (`LocalStorage`, `IndexedDB`) when encryption is enabled.
  - Isolate multi-tenant dynamic key provider functions in `_decryptSaltCache` using caller identity tokens or function references.

- **Acceptance Criteria**:
  - [x] Multi-user envelope encryption test suite passing with cross-user CRUD verification (`envelope-multiuser.spec.ts`).
  - [x] Zero code duplication in collection traversal and lazy page decryption (`decryptPageRows` in `AAPIDataProvider`).
  - [x] Factory module renamed to `encryptionFactory.ts` & `encryptionFactory.spec.ts` with consolidated CNodeCrypto dispatch.
  - [x] Redundant `CNodeCryptoEncryptionProvider.encrypt()` override eliminated in favor of `AEncryptionProvider.encrypt()`.
  - [x] Collection encryption benchmark shows 1 `warmupKey` invocation per array instead of $N$ via `_warmed: true`.
  - [x] Plaintext API responses cached securely when `encryption.enabled` is active.
  - [x] Multi-tenant dynamic key provider functions isolated in `_decryptSaltCache` via `WeakMap` to prevent collisions and memory leaks.
  - [x] Root entity mutation (`result.wrappedKey`) eliminated in `CRSAEncryptionProvider`, maintaining strict field-level encapsulation aligned with `CECDHEncryptionProvider`.
- **Verification**:
  - `npx vitest run packages/katlux-providers/` (41 test files, 461 tests passing)
  - Full suite: 174 test files, 973 tests passing
  - Showcase multi-user envelope demo in `/providers/request/encryption`

-----

## 3. Presets & Styling (`@katlux/presets`, `@katlux/toolkit`)

### [TASK-008] Preset Visual Playground & Live Token Export
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.2.0-alpha`
- **Component / Package**: `@katlux/presets` & `@katlux/showcase`
- **Assignee**: Unassigned
- **Description**:
  Add an interactive token customizer to the showcase where designers can tweak colors, spacing, and border radii in real time, view live component reactions, and export the resulting CSS variables or JSON preset definition.
- **Acceptance Criteria**:
  - [ ] Interactive color pickers and sliders bound to `:root` CSS variables.
  - [ ] "Export Preset" button generating ready-to-use TypeScript/CSS code.
- **Verification**:
  - Showcase page: `/presetting/styling/tokens`

---

## 4. Developer Experience & Showcase

*(All currently scheduled tasks completed. See `todo/completed/milestone-v0.2.0-alpha.md`)*

---

## 5. Architecture & Framework Independence

### [TASK-011] Investigation: Standalone Vue 3 Support Without Nuxt (CSR-Only, No SSR)
- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.3.0`
- **Component / Package**: `@katlux/toolkit`, `@katlux/presets`, `@katlux/block-*`
- **Assignee**: Unassigned
- **Description**:
  Investigate and document the architectural requirements for enabling Katlux UI components to function in standalone Vue 3 applications (e.g. Vite SPA, CSR-only) without requiring Nuxt 3, `#app` aliases, `#imports`, or Nitro server dependencies.

  #### Pillar 3: Framework Independence (Standalone Vue 3 Support)
  - **Abstract Nuxt Dependencies (`#app`)**:
    Replace direct imports of `useAppConfig()` and `useState()` with an internal `useKatluxContext()` that falls back to Vue's native `provide()` / `inject()`.
  - **Link Resolver**:
    Replace `<NuxtLink>` in default components with a dynamic resolver:
    ```vue
    <component :is="resolveLinkComponent()" :to="href">
    ```
    This allows Katlux to render `NuxtLink` in Nuxt, `RouterLink` in Vue Router SPAs, or standard `<a>` tags in standalone contexts.
  - **Dual Entry Packaging**:
    Export `@katlux/toolkit` as both a Nuxt module (`@katlux/toolkit/nuxt`) and a pure Vue 3 plugin (`@katlux/toolkit/vue` via `app.use(createKatlux())`).
- **Acceptance Criteria**:
  - [ ] Audit all Nuxt-specific dependencies in `@katlux/toolkit`: `#app` imports (`useNuxtApp`, `useAppConfig`, `useRuntimeConfig`), template/preset resolvers, and auto-imported composables.
  - [ ] Implement `useKatluxContext()` abstraction falling back to native Vue `provide()` / `inject()`.
  - [ ] Implement dynamic link component resolver (`resolveLinkComponent()`) supporting `NuxtLink`, `RouterLink`, and native `<a>`.
  - [ ] Prototype dual-entry packaging exporting both Nuxt module (`@katlux/toolkit/nuxt`) and pure Vue plugin (`@katlux/toolkit/vue` via `createKatlux()`).
  - [ ] Evaluate template compilation: investigate compatibility of Pug templates in standard Vite + `@vitejs/plugin-vue` pipelines.
  - [ ] Document technical strategy and necessary refactorings in a comprehensive RFC.
- **Verification**:
  - Feasibility RFC document in `docs/` and minimal Vite + Vue 3 test fixture.
