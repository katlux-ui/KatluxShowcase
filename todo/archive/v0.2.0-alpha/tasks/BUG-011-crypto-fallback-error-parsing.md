# [BUG-011] Brittle Decryption Fallback Error Parsing

- **Status**: `[x] COMPLETED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `EncryptionProviders`
- **Assignee**: Antigravity

---

## Description
In `CNodeCryptoEncryptionProvider.ts` and `CWebCryptoEncryptionProvider.ts`, there is a backward compatibility fallback mechanism for older ciphertexts lacking Authenticated Additional Data (AAD) bindings. The fallback relies on checking the `err?.message?.toLowerCase()` for specific strings like `decrypt`, `tag`, `aad`, or `authenticated additional data`. 
Because Web Crypto API error strings are not universally standardized and vary significantly between environments (V8/Node, JavaScriptCore/Safari, SpiderMonkey/Firefox), this string parsing is brittle and may fail to trigger the fallback in certain browsers or future runtimes.

---

## Proposed Fix
- [x] Rely primarily on standard error types (e.g. `err?.name === 'OperationError'`) for MAC validation failures.
- [x] Explore a robust heuristic (such as wrapping the legacy fallback tightly around just the decryption phase) rather than relying on substring matching of error messages.

---

## Resolution
- Implemented `isAuthOrDecryptionError(err)` in `cryptoUtils.ts`, which adheres to W3C Web Cryptography API standards (`err.name === 'OperationError'`), Node.js crypto error codes (`ERR_CRYPTO_OPERATION_FAILED`, `ERR_OSSL_EVP_BAD_DECRYPT`), and recursive `err.cause` checking.
- In `CWebCryptoEncryptionProvider.ts`, preserved `decryptError.name = err.name || 'OperationError'` and `decryptError.cause = err`.
- In `AEncryptionProvider.ts` and `CNodeCryptoEncryptionProvider.ts` (sync and async), replaced brittle string parsing with `isAuthOrDecryptionError` and tightened the heuristic so legacy fallback only executes when field AAD was actually bound (`boundOptions.aad !== options?.aad`).
- Added tests in `security-fixes.spec.ts` covering WebCrypto `OperationError` with non-keyword messages and NodeCrypto legacy fallbacks.

