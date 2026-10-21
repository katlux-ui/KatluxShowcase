# [TASK-029-4] Atomic Account Key Re-wrapping Helper (`CKeyManager.rewrapAccountKeyForUser`)

- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (Medium / Recommended)`
- **Parent Epic**: `[TASK-029]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-029-rogue-admin-crypto-hardening-epic.md)
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` (`CKeyManager.ts`)
- **Assignee**: Unassigned
- **Source Reference**: Security Review Item K4

---

## Rogue-Admin Threat Model & Gaps Closed

In multi-tenant or multi-user enterprise systems with client-side key wrapping:
- An existing member (User A) invites or grants table access to another member (User B) by sharing the organization's Account Data Encryption Key (ADEK).
- The Web Crypto API (`SubtleCrypto`) strictly prohibits wrapping or exporting a `CryptoKey` that has `extractable: false`.
- If an application attempts to perform the re-wrap manually:
  1. It must unwrap User A's envelope with `extractable: true`.
  2. The raw symmetric ADEK is exposed to JavaScript application memory, reactive state, browser devtools, and error telemetry.
  3. The application must then manually encrypt it with User B's public key.
- **Remediation**: `CKeyManager.rewrapAccountKeyForUser()` encapsulates this workflow entirely within an atomic helper:
  - Unwraps the ADEK using User A's private key into a private memory buffer.
  - Immediately encrypts that buffer using User B's public key (RSA-OAEP).
  - Zeroizes the intermediate raw key buffer in a `finally` block.
  - Returns the new wrapped Base64 envelope to app code without ever exposing the raw master key or leaving extractable CryptoKeys in memory.

---

## Technical Specification & API Changes

### Method Signature (`CKeyManager.ts`)
```typescript
export class CKeyManager {
  // Existing:
  // static async wrapAccountKeyForUser(adek: CryptoKey, userPublicKey: CryptoKey): Promise<string>
  // static async unwrapAccountKeyForUser(wrappedKeyBase64: string, userPrivateKey: CryptoKey, ...): Promise<CryptoKey>

  /**
   * Atomically re-wraps an Account Data Encryption Key (ADEK) for a new recipient
   * without exposing the raw extractable symmetric key to caller application code.
   *
   * @param wrappedKeyBase64 - The existing ADEK envelope wrapped with current user's public key
   * @param myPrivateKey - Current user's RSA-OAEP private key
   * @param recipientPublicKey - New recipient's RSA-OAEP public key
   * @returns Base64-encoded wrapped key envelope for the recipient
   */
  static async rewrapAccountKeyForUser(
    wrappedKeyBase64: string,
    myPrivateKey: CryptoKey,
    recipientPublicKey: CryptoKey
  ): Promise<string> {
    const subtle = getSubtleCrypto()
    
    if (myPrivateKey.algorithm.name !== 'RSA-OAEP' || recipientPublicKey.algorithm.name !== 'RSA-OAEP') {
      throw new Error(`[CKeyManager] rewrapAccountKeyForUser requires RSA-OAEP keys.`)
    }

    const wrappedBytes = CKeyManager.fromBase64(wrappedKeyBase64)
    let rawKeyBuffer: ArrayBuffer | undefined

    try {
      // 1. Decrypt raw ADEK bytes using current user's private key
      rawKeyBuffer = await subtle.decrypt(
        { name: 'RSA-OAEP' },
        myPrivateKey,
        wrappedBytes as BufferSource
      )

      // 2. Immediately re-encrypt raw bytes using recipient's public key
      const rewrappedBuffer = await subtle.encrypt(
        { name: 'RSA-OAEP' },
        recipientPublicKey,
        rawKeyBuffer
      )

      return CKeyManager.toBase64(rewrappedBuffer)
    } finally {
      // 3. Guarantee memory zeroization of raw intermediate key material
      wrappedBytes.fill(0)
      if (rawKeyBuffer) {
        new Uint8Array(rawKeyBuffer).fill(0)
      }
    }
  }
}
```

---

## Acceptance Criteria
- [x] `CKeyManager.rewrapAccountKeyForUser()` decrypts an existing user envelope and produces a valid envelope for a second user.
- [x] The recipient user can successfully unwrap the returned envelope via `unwrapAccountKeyForUser()` and decrypt table data encrypted with the original ADEK.
- [x] Immediate memory zeroization (`fill(0)`) is guaranteed via `finally` block even if re-encryption throws.
- [x] Rejects mismatched or unsupported key types (e.g. non-RSA-OAEP) with descriptive errors.
- [x] Comprehensive unit tests added to `packages/katlux-providers/services/EncryptionProvider/CKeyManager.spec.ts`.

---

## Verification
- Test file: `packages/katlux-providers/services/EncryptionProvider/CKeyManager.spec.ts`
- Command: `npx vitest run packages/katlux-providers/services/EncryptionProvider/CKeyManager.spec.ts`
