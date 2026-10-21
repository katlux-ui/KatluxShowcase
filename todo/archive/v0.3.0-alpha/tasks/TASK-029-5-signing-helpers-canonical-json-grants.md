# [TASK-029-5] Signing Helpers, Canonical JSON (JCS) & Access Grant Verification

- **Status**: `[x] COMPLETED`
- **Priority**: `P3 (Low / Optional)`
- **Parent Epic**: `[TASK-029]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-029-rogue-admin-crypto-hardening-epic.md)
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` (`CKeyManager.ts`, `cryptoUtils.ts`, `types.ts`)
- **Assignee**: Unassigned
- **Source Reference**: Security Review Item K5

---

## Rogue-Admin Threat Model & Gaps Closed

In zero-trust client-side encryption architectures:
1. **Key-Substitution Attack**: A compromised database administrator could replace a legitimate user's registered public key in the database with their own key, or create forged access grants assigning themselves access to an account's encrypted data.
2. **Signed Access Grants**: To prevent unauthorized grant injection, access grants (e.g., granting user B access to organization account data) must be cryptographically signed by an authorized admin's private key and verified by the recipient before trusting any wrapped keys.
3. **Canonical Serialization Pitfall**: Developers attempting to sign JSON objects with standard `JSON.stringify(obj)` frequently suffer from signature verification failures or signature malleability due to object property ordering differences, whitespace variations, and floating-point formatting across platforms.

Providing RFC 8785-compliant Canonical JSON serialization alongside high-level ECDSA P-256 signing/verification helpers ensures deterministic, tamper-proof signature generation.

---

## Technical Specification & API Changes

### 1. Canonical JSON Serialization (`cryptoUtils.ts`)
Implement deterministic JSON canonicalization conforming to RFC 8785 (JSON Canonicalization Scheme - JCS):
```typescript
/**
 * Serializes a JavaScript value to a deterministic, canonical JSON string (RFC 8785).
 * Guarantees consistent property sorting, omission of undefined values, and standard number formatting.
 */
export function canonicalizeJson(value: any): string
```

### 2. Digital Signatures & Key Fingerprints (`CKeyManager.ts`)
```typescript
export interface IAccessGrant {
  grantId: string
  accountId: string
  granteeUserId: string
  granterUserId: string
  wrappedKey: string
  expiresAt?: number
  permissions?: string[]
}

export interface ISignedGrant {
  grant: IAccessGrant
  signature: string
  fingerprint: string
}

export class CKeyManager {
  /**
   * Generates an ECDSA P-256 signing key pair.
   */
  static async generateSigningKeyPair(): Promise<IKeyPair>

  /**
   * Generates a deterministic SHA-256 fingerprint for a public key (SPKI or raw).
   * Formatted as `SHA256:<base64url>`.
   */
  static async getKeyFingerprint(publicKey: CryptoKey): Promise<string>

  /**
   * Signs arbitrary data or JSON objects using an ECDSA P-256 private key.
   * Objects are automatically serialized via canonicalizeJson() before hashing.
   */
  static async sign(data: any | string | Uint8Array, privateKey: CryptoKey): Promise<string>

  /**
   * Verifies an ECDSA P-256 signature against original data or JSON object.
   */
  static async verify(data: any | string | Uint8Array, signature: string, publicKey: CryptoKey): Promise<boolean>

  /**
   * Signs a structured access grant, embedding signature and granter key fingerprint.
   */
  static async signGrant(grant: IAccessGrant, granterPrivateKey: CryptoKey): Promise<ISignedGrant>

  /**
   * Verifies the authenticity and integrity of a signed access grant against granter public key.
   */
  static async verifyGrant(signedGrant: ISignedGrant, granterPublicKey: CryptoKey): Promise<boolean>
}
```

---

## Acceptance Criteria
- [x] `canonicalizeJson()` deterministically produces identical string representations regardless of property declaration order in nested objects.
- [x] `sign()` and `verify()` pass round-trip verification across primitives, arrays, and complex nested objects using ECDSA P-256 (SHA-256).
- [x] Any modification to signed grant fields (tampering with `granteeUserId`, `wrappedKey`, or `permissions`) fails verification immediately.
- [x] `getKeyFingerprint()` generates standardized, stable SHA-256 fingerprints for public keys.
- [x] Comprehensive unit tests added to `packages/katlux-providers/services/EncryptionProvider/signing-helpers.spec.ts`.

---

## Verification
- Test file: `packages/katlux-providers/services/EncryptionProvider/signing-helpers.spec.ts`
- Command: `npx vitest run packages/katlux-providers/services/EncryptionProvider/signing-helpers.spec.ts`
