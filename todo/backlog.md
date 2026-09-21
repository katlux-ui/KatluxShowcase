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
- **Component / Package**: `@katlux/providers` (`RequestProvider`, `AAPIDataProvider`, `CAPIFlatClientDataProvider`, `CAPITreeClientDataProvider`, `CWebCryptoEncryptionProvider`)
- **Assignee**: AI Agent
- **Description**:
  Provide an end-to-end payload encryption and decryption pipeline within `@katlux/providers` for zero-trust data storage and in-flight security. This enables sensitive data (such as financial records, customer PII, or audit ledgers) to remain encrypted in transit and at rest in the database, while being decrypted transparently when accessed by authorized clients.

  - **Outbound Encryption**: Automatically encrypts request payload bodies (or designated fields) on the client before dispatching HTTP mutations (`POST`, `PUT`, `PATCH`) via `RequestProvider`.
  - **Inbound Decryption**: Intercepts encrypted API responses (e.g. encrypted customer or transaction lists returned from the backend) and transparently decrypts the dataset into plain rows/entities for UI components and data providers.
  - **Provider & Request Pipeline Integration**:
    - **`RequestProvider` Middleware**: Interceptor hooks for `encryptRequest` and `decryptResponse` supporting standard cipher algorithms (e.g. AES-GCM / Web Crypto API) and standard envelope structures (`{ iv, ciphertext, tag }`).
    - **`IDataProviderOptions` Configuration**: Seamless configuration directly on data provider options (`encryption?: IProviderEncryptionOptions`), enabling automatic decryption of paginated rows and filtering payloads.
  - **Pluggable Key Management**:
    - Support host-provided encryption keys via dynamic key provider callbacks (`keyProvider: () => string | Promise<string> | CryptoKey`).
    - Allows consumer applications to inject secrets securely from runtime config, authenticated user sessions, or external KMS providers.
  - **SSR Security Guard & Deferred Decryption (`decryptOnSSR`)**:
    - Configurable decryption behavior during Server-Side Rendering (`decryptOnSSR: boolean`, default `true`).
    - When `decryptOnSSR: false`: Prevents decryption on the server to ensure sensitive plaintext never resides in server memory, server log traces, or serialized SSR transfer payloads (e.g. `__NUXT_DATA__`).
    - **Hydration Strategy**:
      - If deferred decryption is viable, keep the encrypted payload intact during SSR transfer and automatically trigger client-side decryption immediately upon hydration after data load.
      - If deferred hydration decryption is unfeasible or compromises security guarantees, automatically bypass SSR data fetching (`SSR: false`) and execute client-only data retrieval for encrypted datasets.
- **Acceptance Criteria**:
  - [x] Define `IEncryptionProvider` interface and `IProviderEncryptionOptions` in `@katlux/providers` types.
  - [x] Implement default standard AES-GCM (Web Crypto API) encryption/decryption adapter with extensible cipher hooks.
  - [x] Integrate encryption/decryption interceptors into `RequestProvider` for outbound requests and inbound responses.
  - [x] Support `encryption` configuration in `AAPIDataProvider` and `CAPIFlatClientDataProvider` for seamless row-level and payload decryption.
  - [x] Implement `decryptOnSSR` option (default `true`); when `false`, guard server execution to prevent plaintext leakage into server memory and SSR transfer payloads.
  - [x] Implement client-side post-hydration deferred decryption fallback, or gracefully bypass SSR for protected datasets when deferred transfer is disabled.
  - [x] Support dynamic key resolution via asynchronous `keyProvider` function.
  - [x] Add extensive test coverage:
    - Symmetric encryption/decryption roundtrip tests with varied payload structures (nested objects, arrays, primitives).
    - SSR security guard tests verifying plaintext is excluded from server payloads when `decryptOnSSR = false`.
    - Key rotation, missing key, and invalid key error handling.
    - Corrupt payload and tampering detection (MAC/tag mismatch).
    - Request queue offline compatibility with encrypted payloads.
  - [x] Add documentation and reference guide for encrypted data provider workflows.
- **Verification**:
  - Test command: `npm run test:unit`
  - Unit tests: `packages/katlux-providers/services/EncryptionProvider/CWebCryptoEncryptionProvider.spec.ts`, `RequestProvider/RequestProvider.encryption.spec.ts`, `DataProvider/dataProvider.encryption.spec.ts`

---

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
