# [DEBT-059] Deduplicate PBKDF2 iteration validation and clamping across symmetric providers

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Refactor / Architecture`
- **Related Tasks**: DEBT-053
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T23:36:04.004Z
- **Updated**: 2026-11-21
- **Closed At**: 2026-11-21T00:07:43.781Z

---

## 1. Objective

After DEBT-053 / TASK-120, `CWebCryptoEncryptionProvider.ts` (L242-L247), `CWebCryptoAESCBCProvider.ts` (L359-L364), and `CNodeCryptoEncryptionProvider.ts` (L315-L320, L368-L373, L430-L435) still duplicate the inline `rawIter > maxAllowed` check throwing `ERR_EXCESSIVE_KDF_ITERATIONS` and `Math.min(Math.max(rawIter, 1000), maxAllowed)` clamping, even though `assertMaxAllowedIterations` already exists in `cryptoUtils.ts`.

---

## 2. Scope & Requirements

- Extract a shared `resolveAndClampPbkdf2Iterations` (or equivalent) helper in `packages/katlux-providers/services/EncryptionProvider/cryptoUtils.ts` delegating to `assertMaxAllowedIterations`.
- Adopt the helper across `CWebCryptoEncryptionProvider`, `CWebCryptoAESCBCProvider`, and `CNodeCryptoEncryptionProvider` (async + sync).

---

## 3. Notes

Follow-up architectural polish identified during DEBT-053 review. Non-blocking minor cleanup.

---

## 4. Acceptance Criteria

- [x] Add a shared helper in cryptoUtils.ts (building on assertMaxAllowedIterations) to resolve, validate against maxAllowedIterations (preserving ERR_EXCESSIVE_KDF_ITERATIONS), and clamp PBKDF2 iterations to [1000, maxAllowed].
- [x] Replace the repeated inline rawIterations > maxAllowed and Math.min(Math.max(rawIter, 1000), maxAllowed) blocks in CWebCryptoEncryptionProvider.ts, CWebCryptoAESCBCProvider.ts, and CNodeCryptoEncryptionProvider.ts with the shared helper.
- [x] Verify PBKDF2 iteration ceiling and clamping unit tests, full npm run ai:test, and npm run ai:check pass cleanly.
