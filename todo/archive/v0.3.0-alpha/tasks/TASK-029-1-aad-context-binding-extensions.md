# [TASK-029-1] Context-Bound AEAD & Dynamic AAD Extensions (`aadFields`, `aad` callback)

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Parent Epic**: `[TASK-029]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-029-rogue-admin-crypto-hardening-epic.md)
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` (`AEncryptionProvider`, `types.ts`, `DataProvider`)
- **Assignee**: Antigravity
- **Source Reference**: Security Review Item K1

---

## Rogue-Admin Threat Model & Gaps Closed

In current Katlux providers, Authenticated Additional Data (AAD) for encrypted fields binds only:
`aad:${baseAad}|record:${recordId}|req:${method}:${url}|field:${field}`

Because the AAD does not incorporate surrounding record context or foreign keys, a database administrator or compromised API server can perform three integrity-violating attacks that still pass AES-GCM authentication tag verification:
1. **Moving Child Rows**: A malicious admin can change an address or transaction row's `contact_id` / `account_id` foreign key. The row's `id` and encrypted fields remain unchanged, so the ciphertext decrypts successfully under a different parent entity without triggering an auth tag failure.
2. **Tampering with Plaintext Sibling Columns**: Swapping `contact_type_id` (causing a phone number to be interpreted as an email address) or flipping boolean flags (`is_primary`, `is_admin`, `is_verified`) leaves ciphertext untouched and valid.
3. **Ciphertext Version Mixing**: A rogue admin can replace a newer ciphertext with a valid older ciphertext for the same field from database backups or transaction logs. Binding a row `version` or `updated_at` column into the field's AAD prevents mixing field versions within a row.

---

## Technical Specification & API Changes

### 1. Type Definitions (`types.ts`)
Extend `IProviderEncryptionOptions` and `IEncryptionContext`:
```typescript
export interface IProviderEncryptionOptions {
  // Existing:
  // aad?: string | Uint8Array | ArrayBuffer

  /**
   * Static base AAD or dynamic callback function evaluated per record and field.
   */
  aad?: string | Uint8Array | ArrayBuffer | ((record: any, field: string) => string | Uint8Array | ArrayBuffer)

  /**
   * Sibling record fields to deterministically bind into AEAD additional data.
   * e.g. ['contact_id', 'contact_type_id', 'version']
   */
  aadFields?: string[]

  /**
   * Optional base AAD prefix when aadFields is enabled.
   */
  baseAad?: string
}
```

### 2. Provider Implementation (`AEncryptionProvider.ts`)
Update `_bindFieldAad(data: any, field: string, options?: IEncryptionContext)`:
- Evaluate `aad` if supplied as a function: `typeof options.aad === 'function' ? options.aad(data, field) : options.aad`.
- If `options.aadFields` is provided:
  - Extract the corresponding properties from `data`.
  - Deterministically sort the field names.
  - Serialize into a canonical context string: `|ctx:${field1}=${val1},${field2}=${val2}`.
- Construct the final bound AAD:
  `aad:${baseAad}${recordPart}${contextPart}${reqPart}|field:${field}`
- Ensure both encryption (`encrypt`) and decryption (`decrypt`, `decryptValue`) evaluate the exact same bound AAD.

---

## Acceptance Criteria
- [x] `aadFields: string[]` binds specified record properties deterministically into AES-GCM AAD.
- [x] Modifying any bound sibling field in `data` (e.g. changing `contact_id: 1` to `contact_id: 2`) causes AES-GCM tag verification failure on decryption.
- [x] Modifying a bound `version` column causes decryption rejection (tamper detection against stale version injection).
- [x] Dynamic callback `aad: (record, field) => string` is evaluated per record and bound into the cipher operation.
- [x] Backward compatibility: when neither `aadFields` nor dynamic `aad` callback is configured, default AAD behavior is preserved.
- [x] Unit & integration tests in `packages/katlux-providers/services/EncryptionProvider/` asserting:
  - Successful roundtrip with `aadFields`.
  - Decryption failure when sibling foreign key is modified.
  - Decryption failure when bound version is rolled back.
  - Correct execution across array batches and single-object records.

---

## Verification
- Test file: `packages/katlux-providers/services/EncryptionProvider/aad-context-binding.spec.ts`
- Command: `npx vitest run packages/katlux-providers/services/EncryptionProvider/aad-context-binding.spec.ts`
