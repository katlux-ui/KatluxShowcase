# [BUG-003] No AAD Binding (Authenticated Additional Data)

- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (High)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `AEncryptionProvider`
- **Assignee**: Antigravity

---

## Description
AES-GCM envelopes do not currently bind Authenticated Additional Data (AAD) at the field or record level.
`CWebCryptoEncryptionProvider.ts` accepts `options.aad`, but the iterating encryption engine (`AEncryptionProvider.ts`) never dynamically injects the `record.id` or `fieldName`.
As a result, encrypted envelopes are completely interchangeable. A malicious actor with database write access could swap the ciphertext of User A's `ssn` field with User B's `balance` field, and the client would decrypt and accept it as valid.

---

## Proposed Fix
- [x] Update `AEncryptionProvider.ts` to automatically bind the record ID and field name (or a deterministic hash of them) into `options.aad` during value-level encryption and decryption.
- [x] Verify that modifying `aad` causes GCM decryption to safely reject forged ciphertexts.

---

## Technical Notes
- Backwards compatibility must be considered. If old records lack AAD bindings, there needs to be a migration strategy or a fallback check.
