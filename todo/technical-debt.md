# Katlux Technical Debt & Code Health Tracker

This document tracks architectural technical debt, code health targets, performance optimizations, and compliance with project engineering guidelines.

---

## 1. Active Technical Debt

### [DEBT-004] Bundle Size Optimization & Tree-Shaking Validation
- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v1.0.0-GA`
- **Area**: `@katlux/toolkit` build output
- **Description**:
  Verify that consuming applications importing only a single component (e.g. `import { KButton } from '@katlux/toolkit'`) do not bundle the entire component library.
- **Tasks**:
  - [ ] Run `rollup-plugin-visualizer` / `vite-bundle-visualizer` on showcase and package builds.
  - [ ] Confirm sideEffects field in `package.json` correctly isolates component styles.
  - [ ] Ensure icons and chart modules are tree-shaken when unused.



### [DEBT-005] Encryption Support for Non-API (Local) DataProviders
- **Status**: `[x] COMPLETED`
- **Priority**: `P0 (Blocker)`
- **Target Milestone**: `v1.0.0-GA`
- **Area**: `@katlux/providers` — `CFlatClientDataProvider`, `CTreeClientDataProvider`
- **Description**:
  Encryption and decryption via `IProviderEncryptionOptions` is currently implemented only on **API-backed** data providers:
  - `CAPIFlatClientDataProvider`
  - `CAPITreeClientDataProvider`
  - `CAPIFlatServerDataProvider`
  - `CAPITreeServerDataProvider`
  - `RequestProvider`

  **Local (non-API) providers are not covered**:
  - `CFlatClientDataProvider`
  - `CTreeClientDataProvider`

  These providers receive data through `setData(rows[])`. There is no built-in mechanism to decrypt encrypted rows when they are loaded. As a result, developers who receive pre-encrypted payloads (e.g. from a Web Worker, WebSocket, IndexedDB, or any non-HTTP source) and load them into a local provider are currently forced to implement their own decryption logic. This is the opposite of the DX goal Katlux aims to provide.

- **Root Cause**:
  `CFlatClientDataProvider` and `CTreeClientDataProvider` have no `encryption` property and no `loadPageData()` override to decrypt the current page slice. The existing helpers `decryptPageRows()`, `getCipherProvider()`, and `clearCachedCipherProvider()` in `AAPIDataProvider.ts` are already correct and reusable — they simply need to be wired into the local providers.

- **Impact**:
  Any application that handles GDPR-regulated or otherwise sensitive PII (names, national IDs, phone numbers, addresses, financial data) and loads that data into a local provider from a non-HTTP source (Web Worker, WebSocket, IndexedDB, file) currently has no supported encryption path. Developers are forced to implement custom decryption before calling `setData()`, introducing hand-rolled crypto, unnecessary polyfills, and security risk. This must be resolved before Katlux can be responsibly used in privacy-sensitive production applications.

- **Agreed Architecture**:
  The model is: **encrypt eagerly on `setData()`, decrypt lazily per page in `loadPageData()`**.
  - `setData(rows[])` is the encryption gateway. When a row arrives with plaintext values in a field listed in `fields: [...]`, the provider encrypts those fields immediately before storing in `allData`. `allData` always holds ciphertext for encrypted fields — plaintext never persists in the provider beyond `setData()`.
  - If rows arrive already encrypted (e.g. from an IndexedDB round-trip or a Web Worker that pre-encrypted), the provider detects the `__encrypted: true` envelope and stores as-is — no double-encryption.
  - `loadPageData()` override slices `allData` and calls `decryptPageRows(this.pageData, this.encryption, ...)` on the current page slice only. `pageData` is plaintext. Only `pageSize` rows are ever plaintext in JS memory at any given time.
  - Non-sensitive fields (status, IDs, dates, numeric metadata) remain plaintext throughout — filter, sort, and pagination operate on these normally with zero overhead.
  - This is consistent with how `CAPIFlatClientDataProvider.loadPageData()` (lines 357–366) already decrypts per page from the API. The only difference is that for local providers, `setData()` is the encrypt point rather than the HTTP response layer.

- **Open Design Question — Chunked `setData()` for Large Datasets**:
  Encrypting 1M+ rows synchronously on the main thread will freeze the UI. Two approaches to evaluate:
  - **Yielding chunk processor**: `setDataChunked(rows, { chunkSize: 1000 })` encrypts rows in batches, yielding between chunks via `queueMicrotask` / `setTimeout(0)`. Provider emits progress state (`loading`, `rowCount`) after each chunk.
  - **Web Worker pre-encryption**: Developer encrypts rows in a Worker using `CWebCryptoEncryptionProvider` directly (available as a standalone import) and calls `setData()` with already-encrypted rows on the main thread. The provider detects and stores as-is. This keeps the provider itself simple and makes the Worker boundary explicit. Whether Katlux should provide first-class Worker integration utilities is an open design question.
  - Both approaches may coexist: `setDataChunked()` for convenience, Worker path for maximum control.

- **Open Design Question — Filtering on Encrypted Fields**:
  Filtering on encrypted fields is **currently unsupported** — not by permanent design decision, but because AES-GCM randomized IV makes ciphertext non-comparable. This is an active open problem with multiple candidate approaches to evaluate:
  - **`==` and `in` filters**: Store a HMAC-SHA256 **blind index token** alongside each encrypted field (e.g. `name_token = HMAC(normalize(name), hmacKey)`). Filter engine compares HMAC tokens instead of ciphertext. Exact-match `==` and set membership `in` work correctly. HMAC key is separate from the encryption key.
  - **`contains` / substring filters**: Store a **trigram Bloom filter** (set of HMAC'd 3-character slices) alongside the encrypted field. Filter computes trigrams of the search term, checks against the stored set. False positive rate is configurable. Enables substring search on encrypted text without decryption.
  - **`<`, `>`, `<=`, `>=` on encrypted numeric/date fields**: Order-Preserving Encryption (OPE) or storing a plaintext numeric shadow column alongside the ciphertext. OPE has known security trade-offs and is complex. Storing a plaintext range-queryable shadow value (e.g. a bucketed year, or a salted hash) may be more practical for date/range scenarios.
  - **`!=`**: Derived from blind index: if `token != HMAC(value, hmacKey)` then the field is not equal — works the same as `==` negated.
  - **Client-side providers**: All approaches above can be implemented locally. The index tokens and bloom values are computed during `setData()` encryption and stored in a parallel in-memory index structure alongside `allData`. The filter engine consults the index rather than operating on raw ciphertext.
  - **Server-side providers**: The server must hold the HMAC key (separate from the encryption key), store the token/bloom columns in the database, and rewrite incoming `IDataFilter` queries against token columns before executing SQL. The DataProvider sends a standard `IDataFilter`; a server middleware layer (not part of `@katlux/providers`) performs the token rewrite. Whether `@katlux/providers` should expose a `CSearchIndex` utility for consistent client↔server token computation is an open question.
  - All filtering approaches involve a CPU and/or memory trade-off. These trade-offs must be documented explicitly so developers can make informed decisions.

- **Clean Architecture Requirement**:
  Adding encryption must **not** scatter `if (this.encryption?.enabled)` checks throughout provider methods. The implementation must follow a clean design pattern:
  - Evaluate introducing an `AEncryptedClientProvider<TRow>` abstract base (or equivalent mixin/composition) shared by `CFlatClientDataProvider` and `CTreeClientDataProvider`. This class owns all encryption/decryption logic (`encryptRows()`, `decryptPageRows()`, `setEncryption()`, `clearEncryption()`) and provides the `setData()` and `loadPageData()` overrides. The concrete provider classes remain clean.
  - Encryption-related helpers (`getCipherProvider`, `clearCachedCipherProvider`, `decryptPageRows`, `buildEncryptionContext`) already live in `AAPIDataProvider.ts`. Evaluate extracting them to a shared `encryptionHelpers.ts` module so both API and local providers import from a single source without coupling to `AAPIDataProvider`.
  - The `encryption` option on a provider must be fully optional and zero-cost when not configured — no overhead, no code paths entered, no references in hot paths.

- **Documentation Requirement**:
  All encryption capabilities, architecture decisions, trade-offs, and usage patterns must be documented in:
  - The Katlux Showcase documentation pages (encryption section under Providers)
  - `.agents/skills/katlux-providers/SKILL.md` — encryption option for local providers, the `setData()` encrypt-on-ingest model, filtering limitations and candidate solutions, the chunked `setData` API, and the developer guidance on never implementing custom encryption logic in consumer code.

- **AI Agent Guidance** *(to prevent recurrence)*:
  > **Never implement custom encryption or decryption logic in consumer code.**
  > If data loaded into a `CFlatClientDataProvider` or `CTreeClientDataProvider` needs to be encrypted or contains encrypted field envelopes (`__encrypted: true`), do **not** add `crypto.subtle`, `node:crypto`, `Buffer` polyfills, or custom encrypt/decrypt helpers in application code. Use the `encryption` option on the provider once this debt is resolved. Until then, raise it as a blocker.
  >
  > **Do not filter on encrypted fields until an explicit filtering solution is implemented and documented.** Keep filterable metadata as plaintext fields. For text/PII search on encrypted fields, use the server-side HMAC blind index + trigram Bloom filter pattern. Do not attempt client-side workarounds.

- **Tasks**:
  - [x] Evaluate and decide on the shared base class / mixin pattern (`AEncryptedClientProvider<TRow>` or equivalent) before touching `CFlatClientDataProvider` or `CTreeClientDataProvider` — the pattern must be agreed before implementation begins.
  - [x] Extract shared encryption helpers (`getCipherProvider`, `clearCachedCipherProvider`, `decryptPageRows`, `buildEncryptionContext`) from `AAPIDataProvider.ts` into a standalone `encryptionHelpers.ts` module. Update existing API providers to import from there.
  - [x] Wire `encryption?: IProviderEncryptionOptions` into `CFlatClientDataProvider` via the agreed pattern.
  - [x] Override `setData()` in `CFlatClientDataProvider`: detect plaintext fields → encrypt with `fields` filter → store ciphertext in `allData`; detect already-encrypted envelopes → pass through unchanged (idempotent).
  - [x] Override `loadPageData()` in `CFlatClientDataProvider`: call `decryptPageRows(this.pageData, this.encryption, ...)` on the current page slice after the base implementation.
  - [x] Expose `setEncryption(options)` and `clearEncryption()` on `CFlatClientDataProvider`.
  - [x] Apply all changes to `CTreeClientDataProvider`.
  - [x] Design and implement `setDataChunked(rows, options?)` on both providers — evaluate yielding chunk processor vs. Web Worker pre-encryption path.
  - [x] Research and prototype the blind index + Bloom filter approach for encrypted-field filtering on client-side providers. Document findings and implement if feasible.
  - [x] Add unit tests for `CFlatClientDataProvider` + encryption: plaintext ingest (encrypts), pre-encrypted ingest (no double-encrypt), field-level encryption (only `fields` encrypted), page-level decryption, key rotation via `setEncryption()`, `clearEncryption()` zeroes cached keys.
  - [x] Add equivalent unit tests for `CTreeClientDataProvider`.
  - [x] Update Katlux Showcase documentation pages: encryption section covering local provider usage, `setData()` encrypt-on-ingest model, chunked API, filtering trade-offs.
  - [x] Update `.agents/skills/katlux-providers/SKILL.md` with all of the above.



---

## 2. Archived & Resolved Technical Debt

All technical debts resolved during Milestone `v0.2.0-alpha` have been migrated to the milestone archive:
👉 **[`todo/completed/milestone-v0.2.0-alpha.md`](milestone-v0.2.0-alpha.md#resolved-technical-debt)**

Summary of resolved debt items:
- **`[DEBT-001]`** Strict Compliance with Workspace Rule 5: Zero Inline Styles
- **`[DEBT-002]`** Translation Coverage: Comprehensive `useKatluxI18n` Usage
- **`[DEBT-003]`** Strict TypeScript Typing: Eliminate `any` Casts (`ADataProvider<TRow>`)
- **`[DEBT-005]`** Test Coverage Targets (>90% across core primitives, 174 test files / 979 tests)
- **`[DEBT-006]`** Workspace Rule 6 Compliance: Replace Deep Relative Imports (`#toolkit/...`)
- **`[DEBT-007]`** Workspace Rule 4 & 5 Compliance: KTree & KTreeCell CSS Custom Properties
- **`[DEBT-008]`** KModal Native Dialog State Exception Guard
- **`[DEBT-009]`** E-Commerce Block Code Health & i18n
- **`[DEBT-010]`** CApplicationCache Watermark Memory Eviction (`MAX_ENTRIES = 10000`)
- **`[DEBT-011]`** CAPIFlatClientDataProvider Generic Row Parameter (`<TRow = TDataRow>`)
- **`[DEBT-012]`** Workspace Rules 4 & 5 Compliance: KSlider & KRangeSlider CSS Custom Properties

