# [TASK-038] @katlux/providers: Cryptographic Key Pinning Store (TOFU) & Reset Attestation Protocol

- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CKeyManager`, `IKeyPinningStore`, `verifyKeyResetAttestation`
- **Related Tasks**: `[TASK-037]` (re-keying keeps public keys stable, so pins survive passphrase changes)
- **Assignee**: AI Agent
- **Completion Date**: 2026-10-21

---

## Description

Add Trust-On-First-Use (TOFU) public key pinning and a signed key-reset attestation protocol to `@katlux/providers`.

Pinning detects a key directory (server API) handing out a substituted public key for a peer. When an authorized admin or recovery flow legitimately replaces a user's keypair, peers holding the old pin would hit a hard mismatch. A signed attestation from a trusted authority lets them accept the new key safely.

**Threat model (must be documented):**
- ✅ Protects against: substituted public keys from a compromised or malicious key directory *after* first contact.
- ❌ Does not protect against: first-contact substitution (TOFU), malicious JavaScript served by the same origin, or XSS. Same-origin script can rewrite `localStorage` / IndexedDB pins. Pinning in a web app is defense-in-depth, not a guarantee.

---

## Acceptance Criteria

### 1. Pin Store (`IKeyPinningStore`)
- [x] Store structured records instead of bare strings, so replay protection has state:
  ```ts
  export interface IKeyPin {
    entityId: string
    fingerprint: string        // CKeyManager.getKeyFingerprint() → "SHA256:<base64url>"
    pinnedAt: number
    attestationSequence: number // last accepted reset sequence, 0 for TOFU
  }

  export interface IKeyPinningStore {
    get(entityId: string): Promise<IKeyPin | null>
    /** Atomic compare-and-set: writes only if the current fingerprint equals `expectedFingerprint` (null = no pin). */
    compareAndSet(entityId: string, expectedFingerprint: string | null, next: IKeyPin): Promise<boolean>
    delete(entityId: string): Promise<void>
    clear(): Promise<void>
  }
  ```
- [x] Adapters:
  - `CMemoryKeyPinningStore`: tests and server-side use.
  - `CLocalStorageKeyPinningStore`: namespaced keys (`katlux:pin:<namespace>:<entityId>`).
  - `CIndexedDBKeyPinningStore`: reuses the existing `KatluxIndexedDB` helper. `compareAndSet` runs inside a single `readwrite` transaction.

### 2. Attestation Schema
- [x] Define the signed attestation (signed with the existing `CKeyManager.sign`, which uses ECDSA P-256 over `canonicalizeJson`):
  ```ts
  export interface IKeyResetAttestation {
    version: 1
    entityId: string
    oldFingerprint: string
    newFingerprint: string
    sequence: number           // strictly increasing per entity
    issuedAt: number           // ms epoch
    expiresAt: number          // ms epoch, max window configurable (default 7 days)
    authorityFingerprint: string
    reason?: string
  }

  export interface ISignedKeyResetAttestation {
    attestation: IKeyResetAttestation
    signature: string
  }
  ```

### 3. Verification (`CKeyManager.verifyAndPinKey`)
- [x] `verifyAndPinKey(entityId, publicKey, { store, trustedAuthorities, fetchAttestation?, clockSkewMs?, onPinChange? })`:
  - `trustedAuthorities`: authority public keys provisioned **out-of-band** (app config/bundle), never fetched from the key directory being protected.
  - No pin → TOFU: `compareAndSet(null, …)` → `{ trusted: true, firstUse: true }`.
  - Pin matches → `{ trusted: true }`.
  - Pin mismatch:
    - No `fetchAttestation` → throw `ERR_KEY_PINNING_MISMATCH`.
    - Otherwise fetch the attestation. It is accepted only if **all** of the following hold, else throw `ERR_KEY_ATTESTATION_INVALID` with a reason code:
      1. `authorityFingerprint` matches a key in `trustedAuthorities`, and the signature verifies with that key.
      2. `entityId` matches.
      3. `oldFingerprint` equals the current pin.
      4. `newFingerprint` equals the presented key's fingerprint.
      5. `issuedAt - clockSkewMs ≤ now ≤ expiresAt + clockSkewMs`.
      6. `sequence > pin.attestationSequence` (replay / rollback protection).
    - On success: `compareAndSet(oldFingerprint, …)` with the new sequence → `{ trusted: true, resetVerified: true }`.
  - `onPinChange(event)` audit hook fires on TOFU pin and on attested reset.
- [x] Authority-side helper `CKeyManager.signKeyResetAttestation(attestation, authorityPrivateKey, authorityPublicKey)`.

### 4. Documentation
- [x] Update the providers encryption skill file with the threat model above and the out-of-band authority key requirement.

---

## Verification

- [x] MITM: a substituted key with no attestation throws `ERR_KEY_PINNING_MISMATCH`.
- [x] Legitimate reset: a valid attestation updates the pin and increments `attestationSequence`.
- [x] Rejection matrix (one test each): untrusted authority, bad signature, wrong `entityId`, `oldFingerprint` ≠ current pin, `newFingerprint` ≠ presented key, expired, not-yet-valid, and replayed/lower `sequence`.
- [x] Concurrency: two parallel `verifyAndPinKey` calls for the same new entity produce exactly one TOFU pin. `compareAndSet` loses cleanly in the race.
- [x] Adapters: the shared contract test suite passes for Memory, LocalStorage (jsdom), and IndexedDB (`fake-indexeddb`).
- [x] Passphrase change (TASK-037) does not trigger a pin mismatch.
