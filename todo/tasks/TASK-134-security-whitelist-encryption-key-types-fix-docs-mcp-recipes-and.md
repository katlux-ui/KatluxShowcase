# [TASK-134] SECURITY: Whitelist encryption key types, fix docs/MCP recipes, and fix hybrid algorithm routing

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: @katlux/providers
- **Type**: `bug`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:42:18.037Z
- **Updated**: 2026-11-26
- **Closed At**: 2026-11-26T14:46:49.482Z

---

## 1. Objective

Wrong key types silently fall back to an empty password, and the documentation's "basic usage" example triggers this exact bug.

- `CWebCryptoEncryptionProvider` constructor expects the key as its first argument, whereas the documentation and MCP recipe show `new CWebCryptoEncryptionProvider({ key, kid, kdf, kdfIterations })`.
- In that case, the options object itself is treated as the key; `new Uint8Array(object)` produces zero bytes, and the key is derived from an empty password without throwing any error. The resulting envelope looks normal (PBKDF2, 600,000 iterations).
- In live testing, a value encrypted with a long password using this pattern was successfully decrypted by raw WebCrypto code using an empty password (without knowing the real password), while the real password failed to decrypt it.
- The same issue occurs for JWK objects, functions returning `{ key }`, `Date` instances, and numbers.
- Additionally, `encryptionFactory.ts` routes hybrid algorithm names such as `RSA-OAEP…+AES-GCM` and `ECDH…+AES-GCM` to plain AES-GCM because they contain `"GCM"`, sending key pairs down the same path.
- The CBC provider turns `"[object Object]"` into the password, whereas the Node provider correctly throws an error.

Affected Files:
- `AEncryptionProvider.ts:83-95, 232-251`
- `keyManager/keyDerivation.ts:25-44`
- `encryptionFactory.ts:27`
- `encryption-symmetric.md:26-32`
- `mcp-helper/src/data/providers.manifest.json:722`

---

## 2. Scope & Requirements

@katlux/providers encryption core (AEncryptionProvider, keyDerivation, encryptionFactory, docs, MCP manifest)

---

## 3. Notes

Wave 1 (Unified Crypto Core) — Priority 1 (Security), Priority 2 (Good Architecture), and Priority 3 (Lower AI tokens via uniform factory API & strict TypeScript signatures).

---

## 4. Acceptance Criteria

- [x] Whitelist accepted key types (string, Uint8Array/bytes, CryptoKey, function) and throw an explicit error for unsupported types (plain objects, JWK objects, Date, numbers, etc.).
- [x] Update encryption-symmetric.md and mcp-helper/src/data/providers.manifest.json to use the correct constructor signature.
- [x] Handle hybrid algorithm names (e.g., RSA-OAEP+AES-GCM, ECDH+AES-GCM) before the "GCM" substring match in encryptionFactory.ts.
- [x] Add unit tests verifying invalid key types throw and hybrid algorithms route correctly.
- [x] Remove "| any" from AEncryptionProvider and subclass key constructor parameter types so invalid key objects fail at compile time, and centralize runtime key-material validation in one shared helper.
- [x] Standardize docs and MCP recipes on createEncryptionProvider(options) as the canonical uniform entry point (reducing downstream AI prompt tokens) and throw an actionable error when an options object is passed as the key parameter.
