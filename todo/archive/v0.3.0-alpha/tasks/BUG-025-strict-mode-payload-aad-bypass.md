# [BUG-025] Strict Mode Decryption Bypassed via Attacker-Controlled Envelope AAD Flag

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Major / Security)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CWebCryptoEncryptionProvider.ts`, `CNodeCryptoEncryptionProvider.ts`
- **Related Files**: `packages/katlux-providers/services/EncryptionProvider/CWebCryptoEncryptionProvider.ts:455`, `packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.ts:672, 846, 1019`
- **Assignee**: Unassigned

---

## Description

In `CWebCryptoEncryptionProvider.decryptValue()`, the condition determining whether AAD is applied checks:
```ts
const shouldApplyAad = payload.aad === true || (payload.aad === undefined && (options?.bindRequestContextAad === true || options?.aad !== undefined))
```

If an attacker injects or modifies the unauthenticated envelope JSON to set `payload.aad = false` (or provides an old/legacy ciphertext envelope lacking the `aad` flag), `shouldApplyAad` evaluates to `false`. 

Because `shouldApplyAad` is false:
1. `decryptParams.additionalData` is never assigned.
2. Web Crypto `subtle.decrypt()` executes without supplying any AAD.
3. If the ciphertext was originally encrypted without AAD (e.g. from an older software version or another context), it decrypts successfully even though the caller explicitly configured `strict: true` and supplied expected AAD context!
4. This permits attackers to substitute un-bound ciphertexts across records or tenants without triggering an authentication failure.
5. In `CNodeCryptoEncryptionProvider.ts`, the outer-field fallback logic similarly skips checking `!options?.strict`.

---

## Acceptance Criteria

1. **Enforce AAD in Strict Mode**:
   - In `strict` mode (`options.strict === true`), if the provider or caller expects AAD (via `options.aad`, `options.bindRequestContextAad`, or field-level context), `payload.aad === false` MUST NOT bypass AAD enforcement.
   - If expected AAD is missing or if the envelope claims `aad: false` while strict context is required, throw `ERR_STRICT_AAD_VIOLATION`.
2. **Node.js Provider Parity**:
   - Align `CNodeCryptoEncryptionProvider.ts` (lines 672, 846, 1019) to strictly enforce AAD and reject fallback paths when `options.strict === true`.
3. **Automated Unit Tests**:
   - Add test cases in `strict-decryption.spec.ts` supplying an envelope with `aad: false` under `strict: true` options and asserting that decryption is rejected.
