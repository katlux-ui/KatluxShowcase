# [TASK-273] Reject falsy invalid key overrides and keyring entries instead of falling back to defaultKey

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-12-18T19:29:45.156Z
- **Updated**: 2026-12-25

---

## 1. Objective

In `AEncryptionProvider.ts` (`resolveRawKey` at L314, `_resolveDecryptionKeyForEnvelope` at L481) and `CNodeCryptoEncryptionProvider.ts` (`resolveRawKeySync` / `resolveRawKeyAsync` at L304-L315), logical OR (`||`) is used to fall back from `keyProvider` / keyring lookups to `this.defaultKey`. When a caller explicitly passes a falsy invalid key value such as `0`, `false`, `NaN`, or `''` (e.g. `cipher.encrypt(data, { key: 0 as any })`), it silently falls back to `this.defaultKey` instead of failing closed with `ERR_INVALID_KEY_TYPE` (unlike `CWebCryptoStreamCipher`, which already rejects `0` and `false`).

---

## 2. Scope & Requirements

- Replace falsy `||` fallback chains for explicit `keyProvider` / `options.key` / matched keyring entries with nullish checks (`!== undefined`) in `packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts` (`resolveRawKey`, `_resolveDecryptionKeyForEnvelope`) and `packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.ts` (`resolveRawKeySync`, `resolveRawKeyAsync`).
- Ensure `undefined` (and intentional unset defaults) still fall back to keyring / `defaultKey`, while `0`, `false`, `NaN`, `null`, and `''` passed explicitly fail closed via `assertValidKeyMaterial` / explicit empty-key validation.
- Add dual-case unit tests (negative invalid falsy overrides + positive omitted/valid key resolution) under `packages/katlux-providers/tests/EncryptionProvider/`.

---

## 3. Notes

Re-milestoned to pre-opensource (Batch A — Key, Provider & Crypto Validation Hardening).

---

## 4. Acceptance Criteria

- [ ] Explicit falsy invalid key overrides (0, false, NaN, '') passed via per-call options.key or keyring entries reject with ERR_INVALID_KEY_TYPE / empty-key error instead of falling back to defaultKey
- [ ] Legitimate undefined/null omission still resolves from the active keyring entry or defaultKey as before
- [ ] Dual-case unit tests added for AEncryptionProvider, WebCrypto GCM/CBC, and CNodeCryptoEncryptionProvider (sync and async)
- [ ] npm run ai:test and npm run ai:check pass cleanly
