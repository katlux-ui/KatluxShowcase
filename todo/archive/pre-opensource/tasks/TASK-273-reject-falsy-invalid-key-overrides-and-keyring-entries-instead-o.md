# [TASK-273] Reject falsy invalid key overrides and keyring entries instead of falling back to defaultKey

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-12-18T19:29:45.156Z
- **Updated**: 2026-12-25
- **Closed At**: 2026-12-25T15:39:42.109Z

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

Replaced falsy `||` fallback chains with nullish coalescing (`??`) and explicit `=== undefined || === null` guards across `AEncryptionProvider` (`resolveRawKey`, `_resolveOutboundKeyringOptions`, `_resolveDecryptionKeyForEnvelope`, `_validateEnvelopeMetadata`, and active-key reuse checks), `CNodeCryptoEncryptionProvider` (`resolveRawKeySync`, `resolveRawKeyAsync`), and `CWebCryptoEncryptionProvider` (`warmupKey`). Added dual-case unit tests in `packages/katlux-providers/tests/EncryptionProvider/AEncryptionProvider.falsy-key-validation.spec.ts` covering `AEncryptionProvider`, `CWebCryptoEncryptionProvider`, `CWebCryptoAESCBCProvider`, and `CNodeCryptoEncryptionProvider` (sync & async). Synced showcase docs, MCP manifests, and provider skill docs. Verified with `npm --workspace=@katlux/mcp-helper run build:manifests`, `npm run ai:test` (528 test files, 3915 tests passed), and `npm run ai:check` (0 errors across all 13 monorepo targets).

---

## 4. Acceptance Criteria

- [x] Explicit falsy invalid key overrides (0, false, NaN, '') passed via per-call options.key or keyring entries reject with ERR_INVALID_KEY_TYPE / empty-key error instead of falling back to defaultKey
- [x] Legitimate undefined/null omission still resolves from the active keyring entry or defaultKey as before
- [x] Dual-case unit tests added for AEncryptionProvider, WebCrypto GCM/CBC, and CNodeCryptoEncryptionProvider (sync and async)
- [x] npm run ai:test and npm run ai:check pass cleanly
