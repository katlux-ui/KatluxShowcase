# [BUG-015] No AAD Binding for Request Context (URL and Method Replay Vulnerability)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `RequestProvider`, `AEncryptionProvider`, `CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider`
- **Assignee**: Antigravity AI
- **Discovered in**: `[TASK-025-1]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/completed-tasks/TASK-025-1-request-queue-encryption.md)

---

## Description
When encrypting outbound mutation request payloads (`POST`, `PUT`, `PATCH`), `RequestProvider` supplies `url` and `method` in `IEncryptionContext`. However, neither `AEncryptionProvider` nor concrete providers (`CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider`) incorporate `url` and `method` into Authenticated Additional Data (AAD) unless `options.aad` is explicitly set by the caller.

Consequently, an encrypted payload intended for `POST /api/transfer-funds` could previously be replayed by a man-in-the-middle or malicious proxy against `PUT /api/transfer-funds` or `POST /api/other-endpoint`, and the receiving provider would decrypt it without an authentication tag failure because no context was bound into the AEAD tag.

## Evidence & Verification
Covered and asserted in `RequestQueue.encryption.spec.ts`:
- Outbound request bodies bind `req:${method}:${url}` into AEAD `additionalData` when `bindRequestContextAad: true` is configured.
- Decrypting captured ciphertext with altered `url` or altered `method` strictly rejects with authentication tag validation failure.
- Decrypting with matching `url` and `method` decrypts the payload accurately.
- Legacy un-bound envelopes (`payload.aad !== true`) cleanly fall back to un-authenticated decryption when receiver supplies request context, guaranteeing full backwards compatibility.
- Both `CWebCryptoEncryptionProvider` and `CNodeCryptoEncryptionProvider` implement identical AEAD request context authentication rules.

## Remediation Applied
1. Updated `IEncryptionContext` and `IProviderEncryptionOptions` in `types.ts` to include `bindRequestContextAad?: boolean`.
2. Implemented `_resolveEffectiveAad(options?: IEncryptionContext, isDecrypt = false)` on `AEncryptionProvider`:
   - During encryption (`isDecrypt=false`): derives canonical `req:${method}:${url}` AAD when `options.bindRequestContextAad === true` and request context is present.
   - During decryption (`isDecrypt=true`): automatically derives canonical `req:${method}:${url}` AAD whenever `url` or `method` are supplied by the receiver.
   - Combines custom `options.aad` deterministically (`${baseAad}|req:${method}:${url}`) when both are present and `bindRequestContextAad: true`.
3. Integrated `_resolveEffectiveAad` into `CWebCryptoEncryptionProvider` (`encryptValue`, `decryptValue`) and `CNodeCryptoEncryptionProvider` (`encryptValue`, `encryptValueSync`, `decryptCiphertextWithKey`) with backwards-compatible fallback for un-bound envelopes.
4. Forwarded `bindRequestContextAad: encOptions.bindRequestContextAad` through `RequestProvider.buildEncryptionContext`.
5. Updated and expanded test suites in `RequestQueue.encryption.spec.ts` and `RequestProvider.encryption.spec.ts`. All 204 test suites (1,237 tests) and TypeScript typechecks pass cleanly.
