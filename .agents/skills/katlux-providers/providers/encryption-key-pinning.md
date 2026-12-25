# Katlux Encryption Architecture: Key Pinning Store (TOFU) & Reset Attestation Protocol

> Part of the Katlux Cryptographic Architecture (`@katlux/providers`).
> See [encryption.md](encryption.md) for the master index.

---

## 1. Threat Model & Overview

Public key pinning detects key directories (server APIs) handing out substituted public keys for peers after first contact. When an authorized admin or recovery flow legitimately replaces a user's keypair, a digitally signed attestation from a trusted authority allows peers holding the old pin to update safely.

- ✅ **Protects against**: Substituted public keys from a compromised, rogue, or untrusted key directory *after* initial contact.
- ❌ **Does not protect against**: First-contact substitution (TOFU attack), malicious JavaScript served by the same origin, or client-side storage tampering via XSS. Pinning in a web application is defense-in-depth.

> [!IMPORTANT]
> **Out-of-Band Authority Distribution**:
> The `trustedAuthorities` public keys MUST be provisioned **out-of-band** (embedded in application bundle or administrative configuration), and **NEVER** fetched dynamically from the key server being protected.

---

## 2. Storage Adapters (`IKeyPinningStore`)

All adapters implement atomic compare-and-set semantics:

```ts
export interface IKeyPin {
  entityId: string
  fingerprint: string        // CKeyManager.getKeyFingerprint() → "SHA256:<base64url>"
  pinnedAt: number
  attestationSequence: number // Sequence counter (0 for TOFU, > 0 for resets)
}

export interface IKeyPinningStore {
  get(entityId: string): Promise<IKeyPin | null>
  compareAndSet(entityId: string, expectedFingerprint: string | null, next: IKeyPin): Promise<boolean>
  delete(entityId: string): Promise<void>
  clear(): Promise<void>
}
```

### Available Adapters
All adapters implement `IKeyPinningStore` and are globally auto-imported by `@katlux/toolkit`. They can be instantiated directly or via the `CKeyPinningStore` namespace (`CKeyPinningStore.Memory`, `CKeyPinningStore.LocalStorage`, `CKeyPinningStore.IndexedDB`):

1. `CMemoryKeyPinningStore` (or `CKeyPinningStore.Memory`): In-memory `Map` store for tests, ephemeral sessions, and server runtimes.
2. `CLocalStorageKeyPinningStore` (or `CKeyPinningStore.LocalStorage`): Browser `localStorage` with namespaced keys (`katlux:pin:<namespace>:<entityId>`).
   - *SSR Guard*: Throws a descriptive `ERR_SSR_STORAGE_UNAVAILABLE` error if accessed in environments lacking `localStorage`.
   - *CAS Serialization & Read-After-Write Hardening*: Serializes per-key mutations via an in-process mutex (and browser Web Locks API `navigator.locks` when available), runs check-write-verify synchronously without async yield between read and write, fails closed on corrupted/malformed stored entries rather than silently resetting TOFU, and performs strict read-after-write verification against a unique CAS version/token to detect concurrent overwrites or silent storage truncation.
   - *Threat Boundary*: Storing pins in `localStorage` provides defense-in-depth against network MITM. However, origin-level script execution (e.g. XSS) or user cache resets (`localStorage.clear()`) wipes pinned state, reverting the store to unpinned TOFU. For multi-tenant or enterprise requirements, combine with signed reset attestations and server-side attestation logs.
3. `CIndexedDBKeyPinningStore` (or `CKeyPinningStore.IndexedDB`): Browser `IndexedDB` using the shared `KatluxIndexedDB` singleton (`key_pins` store). Executes `compareAndSet` within a single `readwrite` transaction to ensure strict concurrency isolation.

---

## 3. Key-Reset Attestation Schema

When an entity's keypair is legitimately replaced, a recovery authority creates and signs an attestation:

```ts
export interface IKeyResetAttestation {
  version: 1
  entityId: string
  oldFingerprint: string
  newFingerprint: string
  sequence: number           // Strictly increasing integer per entity
  issuedAt: number           // Epoch timestamp in ms
  expiresAt: number          // Epoch timestamp in ms (default max window: 7 days)
  authorityFingerprint: string
  reason?: string
}

export interface ISignedKeyResetAttestation {
  attestation: IKeyResetAttestation
  signature: string          // Base64 ECDSA P-256 signature
}
```

### Authority Helper: `CKeyManager.signKeyResetAttestation`
```ts
const signedAttestation = await CKeyManager.signKeyResetAttestation(
  {
    entityId: 'peer-alice',
    oldFingerprint: 'SHA256:old-key-fingerprint',
    newFingerprint: 'SHA256:new-key-fingerprint',
    sequence: 1,
    expiresAt: Date.now() + 86400000,
    reason: 'Hardware token recovery'
  },
  authorityPrivateKey,
  authorityPublicKey
)
```

### Standalone Attestation Verification: `CKeyManager.verifyAttestation`
```ts
const attestation = await CKeyManager.verifyAttestation(
  signedAttestation,
  [authorityPublicKey],
  {
    clockSkewMs: 60000,
    maxExpirationWindowMs: 7 * 86400000
  }
)
```

---

## 4. Verification Pipeline: `CKeyManager.verifyAndPinKey`

```ts
const result = await CKeyManager.verifyAndPinKey('peer-alice', peerPublicKey, {
  store: keyPinningStore,
  trustedAuthorities: [authorityPublicKey], // Or Map / Record of authorities
  fetchAttestation: async (entityId, oldFp, newFp) => {
    return await api.getResetAttestation(entityId, oldFp, newFp)
  },
  onPinChange: (event) => {
    console.log(`Pin updated for ${event.entityId}: ${event.type}`)
  }
})
```

### Verification Flow & Strict Validation Rules:
1. **TOFU (First Use)**: If no pin exists, establishes initial pin with sequence `0`, returns `{ trusted: true, firstUse: true }`, and dispatches `onPinChange` with type `'tofu'`.
2. **Pin Matches**: Returns `{ trusted: true, firstUse: false }`.
3. **Pin Mismatch (MITM Guard)**: If fingerprints differ and no attestation is returned, throws `ERR_KEY_PINNING_MISMATCH`.
4. **Attestation Validation (`verifyAttestation`)**: Accepts new key only if **all rules** pass (otherwise throws `ERR_KEY_ATTESTATION_INVALID`):
   1. `attestation.version === 1` (strict schema versioning).
   2. `authorityFingerprint` matches an authority in `trustedAuthorities`, and the digital signature verifies.
   3. `entityId` matches target peer.
   4. `oldFingerprint` matches current pinned fingerprint.
   5. `newFingerprint` matches presented key fingerprint.
   6. Time validity: `issuedAt - clockSkewMs <= now <= expiresAt + clockSkewMs` and validity window $\le$ `maxExpirationWindowMs`.
   7. `sequence > currentPin.attestationSequence` (replay/rollback protection).
5. **Atomic Update**: On success, updates the pin via `compareAndSet` and dispatches `onPinChange` with type `'attested_reset'`.

---

## 5. Provider Integration & Fail-Closed Configuration (`CRSAEncryptionProvider` / `CECDHEncryptionProvider`)

Asymmetric encryption providers automatically run key pinning on both the **encryption path** (recipient public key) and the **decryption path** (`senderVerifyPublicKey` when configured):

- **Explicit `pinEntityId` Required**: When `pinningStore` (or `pinningOptions.store`) is configured, an explicit non-empty `pinEntityId` MUST be provided for recipient key pinning (and `senderPinEntityId`, falling back to `pinEntityId`, for sender verification key pinning). Key pinning **never** defaults to `kid` or `'default'` (throwing `ERR_KEY_PINNING_ENTITY_ID_MISSING`).
- **Fail-Closed Without Backing Store**: Supplying `pinEntityId`, `senderPinEntityId`, or `pinningOptions` without a backing `pinningStore` (or `pinningOptions.store`) throws an explicit `ERR_KEY_PINNING_STORE_MISSING` configuration error instead of silently disabling key pinning.
- **Fail-Closed Without Sender Verify Key**: Configuring `senderPinEntityId` on decryption without `senderVerifyPublicKey` throws an explicit `ERR_SENDER_SIGNATURE_KEY_MISSING` configuration error for both unsigned and signed envelopes instead of returning early (even when `requireSenderSignature` is omitted or `false`).
