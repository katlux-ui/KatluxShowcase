# [TASK-274] Validate keys/hmacKey eagerly and tighten computeBlindIndex options detection in AEncryptionProvider

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts`)
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-12-18T19:29:45.385Z
- **Updated**: 2026-12-25
- **Closed At**: 2026-12-25T16:11:09.274Z

---

## 1. Objective

In `AEncryptionProvider.ts`, `options.keys` / `setKeyring()` (L147-L157, L226-L229) and `options.hmacKey` / `setHmacKey()` (L151-L157, L243-L252) do not eagerly validate key material via `assertValidKeyMaterial` at construction or setter time, deferring type errors until encrypt/decrypt. Additionally, `computeBlindIndex` (L268-L285) detects `IBlindIndexOptions` using property-presence checks including `'kid' in hmacKeyOrOptions`, so passing an invalid key options object like `{ key, kid }` is silently misclassified as `IBlindIndexOptions` and falls back to `this._hmacKey`.

---

## 2. Scope & Requirements

- Validate `options.hmacKey` and `setHmacKey()` eagerly with `assertValidKeyMaterial` in `packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts`.
- Validate entries in `options.keys` and `setKeyring()` eagerly with `assertValidKeyMaterial` (respecting `allowFunction`, `allowCryptoKey`, and `this._allowsCbcKeyPair()`).
- Tighten `computeBlindIndex` argument disambiguation so objects containing encryption key-bag properties (e.g. `{ key, kid }`, `isEncryptionOptionsObject` without pure blind-index intent) are rejected with `ERR_INVALID_KEY_TYPE` instead of falling back to `this._hmacKey`.
- Add dual-case unit tests under `packages/katlux-providers/tests/EncryptionProvider/` verifying eager rejection and valid keyring/`hmacKey`/`IBlindIndexOptions` behavior.

---

## 3. Notes

Implemented eager key-material validation for `options.keys`, `setKeyring()`, `options.hmacKey`, and `setHmacKey()` in `AEncryptionProvider.ts` (plus `isAsymmetricKeyPairLike` / `allowAsymmetricKeyPair` in `cryptoUtils.ts` and `_allowsAsymmetricKeyPair()` overrides in `CRSAEncryptionProvider.ts` and `CECDHEncryptionProvider.ts`, and excluding JWK objects with `kty` from `isEncryptionOptionsObject`), and tightened `computeBlindIndex` options disambiguation so only pure `IBlindIndexOptions` plain objects are treated as options while encryption options bags (e.g. `{ key, kid }`) and invalid key types fail closed with `ERR_INVALID_KEY_TYPE` instead of falling back to `this._hmacKey`. Added dual-case unit tests in `AEncryptionProvider.eager-key-and-blind-index-validation.spec.ts` and updated `AEncryptionProvider.falsy-key-validation.spec.ts`. Synced showcase docs (`AEncryptionProvider.vue`), MCP manifests (`providersManifest.mjs` + rebuilt manifests), and skill docs (`encryption-field-level.md`). Verified with `npm --workspace=@katlux/mcp-helper run build:manifests`, `npm run ai:test` (529 files / 3926 tests passed), targeted re-run (9/9 passed after 1-line test cast fix), and `npm run ai:check` (0 errors across all 13 monorepo targets).

---

## 4. Acceptance Criteria

- [x] Invalid keys in options.keys, setKeyring(), options.hmacKey, and setHmacKey() are rejected eagerly with ERR_INVALID_KEY_TYPE at construction/setter time
- [x] computeBlindIndex(value, { key, kid }) rejects an options-like object as invalid key material instead of silently misclassifying it as IBlindIndexOptions and falling back to this._hmacKey
- [x] Dual-case unit tests cover valid keyrings/hmacKeys/IBlindIndexOptions alongside invalid entries and { key, kid } objects
- [x] npm run ai:test and npm run ai:check pass cleanly
