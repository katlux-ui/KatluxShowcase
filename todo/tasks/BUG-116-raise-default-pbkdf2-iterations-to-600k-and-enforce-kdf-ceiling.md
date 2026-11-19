# [BUG-116] Raise Default PBKDF2 Iterations to 600k and Enforce KDF Ceiling in CKeyManager

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Bugfix / Security`
- **Related Tasks**: TASK-079, BUG-098
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Split from BUG-098 (finding m4): While `DEFAULT_MAX_ALLOWED_ITERATIONS` was raised from `350_000` to `1_000_000` (`cryptoUtils.ts:273`), the default PBKDF2-HMAC-SHA256 iteration count across `CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider`, `CWebCryptoAESCBCProvider`, `CKeyManager`, and `reencryptBatch` remains `310_000` instead of OWASP's current `600_000` recommendation. Additionally, `CWebCryptoStreamCipher.ts:106` still hardcodes `iterations: 310_000` with no configuration option, and `CKeyManager.deriveKey`, `deriveAuthAndEncryptionKeys`, and `deriveBlindIndexHmacKey` do not enforce `maxAllowedIterations`.

---

## 2. Scope & Requirements

- Centralize `DEFAULT_PBKDF2_ITERATIONS = 600_000` and update symmetric providers, `CKeyManager`, and `reencryptBatch` defaults.
- Expose `kdfIterations` in `IStreamEncryptionOptions` / `IStreamDecryptionOptions` (`CWebCryptoStreamCipher.ts`).
- Enforce `maxAllowedIterations` ceiling in `CKeyManager` KDF methods.

---

## 3. Acceptance Criteria

- [x] Export a shared `DEFAULT_PBKDF2_ITERATIONS = 600_000` constant aligned with current OWASP PBKDF2-HMAC-SHA256 recommendations (while preserving configurable `kdfIterations` for 100k edge runtimes).
- [x] Update `CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider`, `CWebCryptoAESCBCProvider`, `CKeyManager`, and `reencryptBatch` to use `DEFAULT_PBKDF2_ITERATIONS`.
- [x] Expose `kdfIterations` in `IStreamEncryptionOptions` / `IStreamDecryptionOptions` and `CWebCryptoStreamCipher` instead of hardcoding `310_000`.
- [x] Enforce `maxAllowedIterations` ceiling in `CKeyManager.deriveKey`, `deriveAuthAndEncryptionKeys`, and `deriveBlindIndexHmacKey`.
