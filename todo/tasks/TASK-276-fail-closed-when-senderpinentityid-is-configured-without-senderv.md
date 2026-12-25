# [TASK-276] Fail closed when senderPinEntityId is configured without senderVerifyPublicKey

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/encryptionHelpers.ts`)
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-12-19T09:28:00.569Z
- **Updated**: 2026-12-25
- **Closed At**: 2026-12-25T17:31:59.832Z

---

## 1. Objective

In `packages/katlux-providers/services/EncryptionProvider/encryptionHelpers.ts` (L967-L996), if a caller configures `pinningStore` + `senderPinEntityId` on a decryptor without providing `senderVerifyPublicKey` (and without `requireSenderSignature: true`), `requireSig` evaluates to `false`. As a result, `verifyAsymmetricEnvelopeSignature` returns early on unsigned or signed envelopes instead of failing closed on the missing `senderVerifyPublicKey` misconfiguration.

---

## 2. Scope & Requirements

- Update `verifyAsymmetricEnvelopeSignature` in `packages/katlux-providers/services/EncryptionProvider/encryptionHelpers.ts` to treat a configured `senderPinEntityId` as requiring `senderVerifyPublicKey` (or failing closed with an explicit error such as `ERR_SENDER_SIGNATURE_KEY_MISSING`) when verifying inbound envelopes.
- Add unit tests covering the misconfiguration case (both unsigned and signed envelopes with `pinningStore` + `senderPinEntityId` and no `senderVerifyPublicKey`).

---

## 3. Notes

Updated `verifyAsymmetricEnvelopeSignature` in `packages/katlux-providers/services/EncryptionProvider/encryptionHelpers.ts` to fail closed with `ERR_SENDER_SIGNATURE_KEY_MISSING` whenever `senderPinEntityId` is configured (via options or defaults) without `senderVerifyPublicKey`, for both unsigned and signed envelopes (regardless of `requireSenderSignature`), while preserving existing behavior when `senderPinEntityId` is omitted or `senderVerifyPublicKey` is provided. Added dual-case RSA/ECDH and direct-helper unit tests in `packages/katlux-providers/tests/EncryptionProvider/key-pinning-and-sender-signature.spec.ts` and synced types JSDoc, showcase docs (`IProviderEncryptionOptions.vue`), MCP manifests (`providersManifest.mjs`, `encryption.manifest.json`, rebuilt `providers.manifest.json`), and skill docs (`encryption-key-pinning.md`, `encryption-threat-model.md`).

Verification:
- `npm --workspace=@katlux/mcp-helper run build:manifests`: passed
- `npm run ai:test`: passed (530 test files, 3,936 tests passed)
- `npm run ai:check`: passed across all 13 monorepo targets (0 errors)

---

## 4. Acceptance Criteria

- [x] When senderPinEntityId is configured on decrypt without senderVerifyPublicKey (and without requireSenderSignature: true), verifyAsymmetricEnvelopeSignature fails closed with an explicit configuration error instead of returning early
- [x] Existing behavior when senderPinEntityId is not configured (or when senderVerifyPublicKey is present) remains unchanged
- [x] Dual-case unit tests added to cover unsigned and signed envelopes with senderPinEntityId configured and senderVerifyPublicKey missing
- [x] npm run ai:test and npm run ai:check pass cleanly
