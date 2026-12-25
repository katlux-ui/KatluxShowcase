# [TASK-276] Fail closed when senderPinEntityId is configured without senderVerifyPublicKey

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/encryptionHelpers.ts`)
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-12-19T09:28:00.569Z
- **Updated**: 2026-12-25

---

## 1. Objective

In `packages/katlux-providers/services/EncryptionProvider/encryptionHelpers.ts` (L967-L996), if a caller configures `pinningStore` + `senderPinEntityId` on a decryptor without providing `senderVerifyPublicKey` (and without `requireSenderSignature: true`), `requireSig` evaluates to `false`. As a result, `verifyAsymmetricEnvelopeSignature` returns early on unsigned or signed envelopes instead of failing closed on the missing `senderVerifyPublicKey` misconfiguration.

---

## 2. Scope & Requirements

- Update `verifyAsymmetricEnvelopeSignature` in `packages/katlux-providers/services/EncryptionProvider/encryptionHelpers.ts` to treat a configured `senderPinEntityId` as requiring `senderVerifyPublicKey` (or failing closed with an explicit error such as `ERR_SENDER_SIGNATURE_KEY_MISSING`) when verifying inbound envelopes.
- Add unit tests covering the misconfiguration case (both unsigned and signed envelopes with `pinningStore` + `senderPinEntityId` and no `senderVerifyPublicKey`).

---

## 3. Notes

Re-milestoned to pre-opensource (Batch A — Key, Provider & Crypto Validation Hardening).

---

## 4. Acceptance Criteria

- [ ] When senderPinEntityId is configured on decrypt without senderVerifyPublicKey (and without requireSenderSignature: true), verifyAsymmetricEnvelopeSignature fails closed with an explicit configuration error instead of returning early
- [ ] Existing behavior when senderPinEntityId is not configured (or when senderVerifyPublicKey is present) remains unchanged
- [ ] Dual-case unit tests added to cover unsigned and signed envelopes with senderPinEntityId configured and senderVerifyPublicKey missing
- [ ] npm run ai:test and npm run ai:check pass cleanly
