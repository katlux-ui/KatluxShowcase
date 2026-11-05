# [DEBT-031] Deep Interactive Testing of Showcase Encryption & Provider Workflows

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (High / Real Security & Workflow Proof)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `apps/showcase/pages/providers/`, `tests/pages/providers.test.ts`
- **Related Files**: `apps/showcase/pages/providers/encryption/*.vue`, `apps/showcase/pages/providers/request/*.vue`, `tests/pages/providers.test.ts`
- **Assignee**: AI Agent

---

## 1. Description & Philosophical Context

In the Katlux architecture, the Showcase pages are **not** solely for visual demoing or documentation; they serve as **realistic, end-to-end integration testing harnesses** where components, crypto services, and data providers run together in a real Vue application context.

An audit of [`tests/pages/providers.test.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/tests/pages/providers.test.ts) revealed that tests for the newly added v0.3.0 encryption and request workflow pages are superficial:
- They merely assert that `h1` headings contain the title and `.api-description` has text.
- Critical interactive elements (`KButton`, `KTextbox`, `KCombobox`) were completely stubbed out with inert wrappers.
- As a result, **zero cryptographic operations, state transitions, or provider routines are executed during tests**. The tests pass even if the key pinning store fails, re-encryption corrupts data, or blind index queries throw errors.

We must replace these cosmetic checks with **deep interactive tests** that run against the showcase pages, exercising the real buttons, inputs, stores, and crypto engines to prove that the features function correctly under real-world usage.

---

## 2. Key Testing Areas & Workflows to Prove

### 1. Key Pinning & Key Storage (`apps/showcase/pages/providers/encryption/key-pinning.vue`)
- **TOFU Key Pinning Workflow**:
  - Mount page with functional button and input stubs that emit click and input events.
  - Trigger *"Pin New Key (TOFU)"* button.
  - Assert that an RSA key pair is generated, hashed via SHA-256 SPKI fingerprint, and stored into `CMemoryKeyPinningStore`.
  - Assert that the active pinned record section renders in the DOM with the matching `entityId` and fingerprint.
  - Assert that `isPinned` becomes `true` and the pin button is disabled.
- **Key Verification Workflow**:
  - Trigger *"Verify Current Key"* button.
  - Assert that verification passes against the stored fingerprint and the status banner displays `"Key Verified"`.
- **MITM & Tamper Detection Workflow**:
  - Trigger *"Simulate MITM Attack"* button.
  - Assert that the rogue public key substitution is detected, `compareAndSet` rejects the operation, a `"Tamper Detected"` security danger banner renders, and an audit entry is prepended to the audit log trail.
- **Reset Pin Workflow**:
  - Trigger *"Clear Pin"* button.
  - Assert that the pinned key is cleared from the store, `currentPin` is removed from the DOM, and `isPinned` flips back to `false`.

### 2. Dataset Migration & Re-encryption (`apps/showcase/pages/providers/encryption/migration.vue`)
- **Batch Re-encryption Orchestration**:
  - Mount page and verify initial mock dataset (5 employee records encrypted with legacy key `k2025`).
  - Trigger *"Start Dataset Re-encryption"* button.
  - Verify that `reencryptDataset` runs in batches across the mock rows.
  - Await migration completion: assert that `progress.scannedRows === 5`, `progress.migratedRows === 5`, and `isCompleted === true`.
- **Data Integrity & Key Rotation Proof**:
  - Inspect all 5 rows in `mockRows`: assert that every row's `currentKid` has been migrated from `k2025` to `k2026`.
  - Verify `decryptedSalary` on each migrated row matches the original plaintext dollar amounts (`$145,000`, `$110,000`, etc.), proving zero data loss during re-encryption.
- **Dataset Reset**:
  - Trigger *"Reset Original Dataset"* button and assert all rows revert back to `k2025`.

### 3. Multi-KID Blind Index Search (`apps/showcase/pages/providers/encryption/blind-index-search.vue`)
- **Initial Encrypted State**:
  - Await dataset initialization: assert that 4 users are created with AES-GCM encrypted emails and HMAC-SHA256 blind index tokens across mixed keys (`k2025` and `k2026`).
- **Encrypted Query Execution**:
  - Set `searchTerm` to `"alice@securesuite.io"` and trigger *"Execute Encrypted Search"*.
  - Assert that candidate HMAC tokens are generated for both the active key (`k2026`) and search-only key (`k2025`).
  - Assert that `rewriteEncryptedFilters` generates an AST filter with operator `in` targeting column `email_bidx`.
  - Assert that `matchingRows` strictly contains Alice's row (1 record), proving blind index search works over ciphertext.
- **Non-Matching & Reset Queries**:
  - Search for a non-existent email (e.g. `"unknown@corp.com"`): assert that candidate tokens are generated but `matchingRows` is empty.
  - Trigger *"Reset Search"*: assert `matchingRows` returns to showing all 4 records.

### 4. Request Queue & Registry Pages (`apps/showcase/pages/providers/request/`)
- Verify request queue concurrency, priority queueing, and deduplication behavior in `request-queue.vue`.
- Verify provider discovery and registry metadata display in `request-provider-registry.vue`.

---

## 3. Acceptance Criteria

- [x] **Real Key Pinning Proof**:
  - `tests/pages/providers.test.ts` interactively tests `key-pinning.vue`: TOFU pinning, fingerprint generation, store persistence, MITM tamper detection, security rejection banners, and store clearing.
- [x] **Real Re-encryption Proof**:
  - `tests/pages/providers.test.ts` interactively tests `migration.vue`: triggers `reencryptDataset`, verifies batch progress telemetry, asserts all 5 rows update to `k2026`, and confirms plaintext salary integrity after decryption.
- [x] **Real Blind Index Search Proof**:
  - `tests/pages/providers.test.ts` interactively tests `blind-index-search.vue`: generates candidate tokens across multi-KID keyring, transforms AST filter via `rewriteEncryptedFilters`, and filters encrypted dataset accurately without plaintext leaks.
- [x] **Zero Shallow Stubs**:
  - Replace inert stub buttons in `tests/pages/providers.test.ts` with functional event-emitting stubs (`@click="$emit('click')"`).
- [x] **CI & Diagnostics**:
  - `npm run ai:check` reports 0 errors.
  - `npm run ai:test -- tests/pages/providers.test.ts` passes cleanly with all deep assertions verified.

