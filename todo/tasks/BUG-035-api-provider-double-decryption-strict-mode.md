# [BUG-035] API Client Provider Double-Decryption Crash in Strict Mode

- **Status**: `[ ] TODO`
- **Priority**: `P1 (Critical / Functional)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CAPIFlatClientDataProvider.ts`, `encryptionHelpers.ts`
- **Related Files**: `packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider.ts:631-640`, `packages/katlux-providers/services/DataProvider/encryptionHelpers.ts:116-118`, `packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts:445-446, 727-742`
- **Assignee**: Unassigned

---

## Description

In `CAPIFlatClientDataProvider.loadPageData()`:
1. When a new page of data is loaded or sorted, `loadPageData` calls `decryptPageRows()` to decrypt the incoming page records.
2. In certain execution flows (such as remounting or re-rendering with `pageData`), `loadPageData` is called when `pageData` already contains decrypted plaintext rows.
3. In strict mode (`strict: true`) with field-level encryption (`options.encryption.fields`), `decryptFields()` checks each configured field.
4. If a field contains unencrypted plaintext instead of an encrypted envelope (`{ __encrypted: true, ciphertext, iv }`), strict decryption throws:
   `Strict decryption violation: field '<field>' contains unencrypted plaintext.`
5. Because `loadPageData` lacks an error guard or idempotency check to verify if the rows are already decrypted, this throws an unhandled promise rejection, breaking the page load completely.

---

## Acceptance Criteria

1. **Idempotent Page Decryption Guard**:
   - `decryptPageRows()` must inspect candidate rows before invoking `decryptFields()`.
   - If rows are already decrypted (fields do not match `isEncrypted()`), skip decryption gracefully without throwing a strict mode violation.
2. **Unhandled Rejection Protection**:
   - Wrap page decryption in `loadPageData` with proper error handling and dispatch errors through `onError` callbacks.
3. **Automated Unit Tests**:
   - Add a test in `CAPIFlatClientDataProvider.spec.ts` passing already-decrypted rows through `loadPageData` with `{ strict: true, fields: ['email'] }` and verifying no crash occurs.
