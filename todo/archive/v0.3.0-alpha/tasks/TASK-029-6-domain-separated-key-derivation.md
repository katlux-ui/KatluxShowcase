# [TASK-029-6] Domain-Separated Key Derivation Helper (`CKeyManager.deriveAuthAndEncryptionKeys`)

- **Status**: `[x] COMPLETED`
- **Priority**: `P3 (Low / Optional)`
- **Parent Epic**: `[TASK-029]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-029-rogue-admin-crypto-hardening-epic.md)
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` (`CKeyManager.ts`, `types.ts`)
- **Assignee**: Unassigned
- **Source Reference**: Security Review Item K6

---

## Rogue-Admin Threat Model & Gaps Closed

In zero-knowledge and end-to-end encrypted client architectures:
- Users log in using a single human password or passphrase.
- **Key Reuse Vulnerability**: If the client derives a single cryptographic key from this password and uses it for both server authentication (e.g., SRP authentication, server challenge response, or auth token HMAC) and local payload/database encryption, a compromised server or rogue administrator who intercepts the authentication exchange can deduce or crack the key used to decrypt sensitive database columns.
- **Domain Separation Principle**: Rigorous cryptographic systems require distinct, cryptographically isolated keys for distinct domains (Authentication vs. Data Encryption).
- **Remediation**: `CKeyManager.deriveAuthAndEncryptionKeys()` provides a standard, hardened two-stage key derivation pipeline:
  1. Stage 1 (Password Stretching): PBKDF2-HMAC-SHA256 (310,000 OWASP iterations) stretches the low-entropy user password and salt into a high-entropy pseudo-random master secret.
  2. Stage 2 (Domain Expansion): HKDF-Expand generates two cryptographically independent subkeys using domain-separated context tags (`katlux-auth-key-v1` and `katlux-encryption-key-v1`).
  3. Guarantees: Full compromise of the authentication key reveals zero mathematical information about the data encryption key.

---

## Technical Specification & API Changes

### Method Signature (`CKeyManager.ts`)
```typescript
export interface IDomainDerivedKeys {
  authKey: CryptoKey
  encryptionKey: CryptoKey
  salt: string
}

export interface IDeriveAuthAndEncryptionOptions {
  iterations?: number
  hash?: 'SHA-256' | 'SHA-512'
  authKeyLength?: 128 | 256
  encryptionKeyLength?: 128 | 256
  authInfo?: string
  encryptionInfo?: string
  extractable?: boolean
}

export class CKeyManager {
  // Existing:
  // static async deriveKey(passphrase, options): Promise<{ key: CryptoKey; salt: string }>

  /**
   * Derives two domain-separated, cryptographically isolated keys from a user password and salt:
   * 1. `authKey`: For client authentication, SRP, or server challenge proofs.
   * 2. `encryptionKey`: For AES-GCM local and field-level data encryption.
   *
   * @param password - Master user password or passphrase
   * @param salt - Salt (or omitted to generate a secure random 16-byte salt)
   * @param options - PBKDF2 and HKDF configuration options
   */
  static async deriveAuthAndEncryptionKeys(
    password: string | Uint8Array | ArrayBuffer,
    salt?: Uint8Array | ArrayBuffer | string,
    options?: IDeriveAuthAndEncryptionOptions
  ): Promise<IDomainDerivedKeys>
}
```

---

## Acceptance Criteria
- [x] `deriveAuthAndEncryptionKeys()` derives both an `authKey` and an `encryptionKey` from a single password input.
- [x] The derived keys are mathematically independent (assert distinct raw key bytes).
- [x] Intermediate master key buffer is zeroized in memory immediately following derivation.
- [x] Generates a cryptographically secure 16-byte salt when `salt` is not provided, returning it as Base64.
- [x] Both keys are functional in their respective crypto algorithms (e.g. `authKey` for HMAC/import, `encryptionKey` for AES-GCM encrypt/decrypt).
- [x] Unit tests in `packages/katlux-providers/services/EncryptionProvider/CKeyManager.spec.ts`.

---

## Verification
- Test file: `packages/katlux-providers/services/EncryptionProvider/CKeyManager.spec.ts`
- Command: `npx vitest run packages/katlux-providers/services/EncryptionProvider/CKeyManager.spec.ts`
