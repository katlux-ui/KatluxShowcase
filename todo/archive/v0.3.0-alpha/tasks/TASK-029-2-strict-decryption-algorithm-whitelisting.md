# [TASK-029-2] Strict Decryption Mode, Algorithm Whitelisting & Per-Field Error Reporting

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Parent Epic**: `[TASK-029]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-029-rogue-admin-crypto-hardening-epic.md)
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` (`AEncryptionProvider`, `types.ts`, `DataProvider`)
- **Assignee**: Completed
- **Source Reference**: Security Review Item K2

---

## Rogue-Admin Threat Model & Gaps Closed

### 1. Plaintext Injection & Polymorphic Passthrough Attack
In Katlux providers, encryption is designed to be idempotent and polymorphic:
- `isEncrypted` checks if `payload.__encrypted === true`.
- During decryption in `AEncryptionProvider`, `keysToDecrypt` only selects fields where `this.isEncrypted(item[key])` is true.
- Any unencrypted value in a configured encrypted column (`encryption.fields`) is simply ignored and passed straight through to application state.
**Vulnerability**: A rogue database administrator or backend attacker can write fake unencrypted plaintext (e.g. counterfeit tax number, modified shipping address, or falsified bank account) directly into an encrypted column. Because the client passes through non-envelopes, the user interface renders the injected plaintext as if it were authentic, verified confidential data.

### 2. Algorithm Downgrade & Unauthorized Key Substitution
- An attacker could manipulate envelope metadata (`alg`) to downgrade to weaker or deprecated algorithms (e.g. unauthenticated CBC without integrity validation).
- An attacker could supply an unexpected `kid` (Key Identifier) or an envelope encrypted with an untrusted party's key.

### 3. All-or-Nothing Decryption Crashes
- Currently, when AES-GCM authentication fails on a corrupted or tampered cell, `decrypt()` throws an unhandled error, crashing the entire dataset load or throwing an unhandled promise rejection.
- The UI should not crash completely, nor should it silently render blank or fraudulent data. Instead, tampered cells must be flagged with a warning indicator (⚠) while preserving the rest of the valid rows.

---

## Technical Specification & API Changes

### 1. Type Definitions (`types.ts`)
Extend `IProviderEncryptionOptions` and `IEncryptionContext`:
```typescript
export interface IDecryptErrorInfo {
  record: any
  field: string
  value: any
  error: Error
  index?: number
}

export interface IProviderEncryptionOptions {
  /**
   * Enforces strict encryption validation. When true:
   * 1. Any field in `fields` that is NOT an encrypted envelope triggers a decryption error.
   * 2. Envelope algorithm MUST match `allowedAlgorithms`.
   * 3. Envelope `kid` (if present) MUST match `allowedKids`.
   * Default: false (for backwards compatibility).
   */
  strict?: boolean

  /**
   * Whitelist of permitted cryptographic algorithms (e.g. ['AES-GCM']).
   * Defaults to ['AES-GCM'] in strict mode.
   */
  allowedAlgorithms?: string[]

  /**
   * Whitelist of allowed Key Identifiers (kid).
   */
  allowedKids?: string[]

  /**
   * Hook invoked whenever decryption fails for an individual field or row.
   * Return value can override the cell value (e.g. DecryptError sentinel).
   */
  onDecryptError?: (info: IDecryptErrorInfo) => any
}
```

### 2. Error Reporting & Sentinel Architecture
- Export `export const DECRYPT_ERROR_SENTINEL = Symbol.for('katlux.decrypt_error')` (or an object with symbol identifier `{ [DECRYPT_ERROR_SYMBOL]: true, message: string }`).
- In `AEncryptionProvider.decrypt`:
  - When `options.strict === true`:
    - Iterate all target fields defined in `options.fields`.
    - If `item[field]` is defined and not `isEncrypted(item[field])`, treat as an injection error:
      ```typescript
      const err = new Error(`[AEncryptionProvider] Strict decryption violation: field '${field}' contains unencrypted plaintext.`)
      ```
  - When decrypting envelope:
    - Check `allowedAlgorithms`: if `payload.alg` is not in the whitelist, reject with algorithm mismatch error.
    - Check `allowedKids`: if `payload.kid` is present and not in the whitelist, reject with unauthorized key error.
  - On catch:
    - If `onDecryptError` is provided, call `onDecryptError(info)` and assign its return value to the cell.
    - Attach error metadata to row: `item.__decryptErrors = { ...item.__decryptErrors, [field]: error }`.
    - If no custom hook is provided, assign a safe fallback marker (e.g. `"[⚠ Decryption Error]"`) rather than throwing and crashing the entire batch, unless `strict: true` and `onDecryptError` explicitly rethrows.

---

## Acceptance Criteria
- [x] In `strict: true` mode, plain unencrypted values in configured `fields` are flagged as security violations and do NOT pass through as valid data.
- [x] Envelope with `alg` not in `allowedAlgorithms` is rejected immediately.
- [x] Envelope with `kid` not in `allowedKids` is rejected immediately.
- [x] Per-field `onDecryptError` callback receives accurate `{ record, field, value, error, index }`.
- [x] Tampered cells populate `__decryptErrors[field]` and safe placeholder without crashing the rest of the valid rows in `CFlatClientDataProvider` and `CAPIFlatServerDataProvider`.
- [x] Unit & integration tests in `packages/katlux-providers/services/EncryptionProvider/strict-decryption.spec.ts`.

---

## Verification
- Test file: `packages/katlux-providers/services/EncryptionProvider/strict-decryption.spec.ts`
- Command: `npx vitest run packages/katlux-providers/services/EncryptionProvider/strict-decryption.spec.ts`
