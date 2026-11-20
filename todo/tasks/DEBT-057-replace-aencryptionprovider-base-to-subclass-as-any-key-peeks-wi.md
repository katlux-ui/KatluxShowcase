# [DEBT-057] Replace AEncryptionProvider base-to-subclass `as any` key peeks with typed protected hooks

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Refactor / Architecture`
- **Related Tasks**: DEBT-053
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T23:35:49.002Z
- **Updated**: 2026-11-20

---

## 1. Objective

In `packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts`, `_validateEnvelopeMetadata` (L298) reads `(this as any)._cachedKey` and `_resolveDecryptionKeyForEnvelope` (L379) reads `(this as any).privateKey || (this as any).recipientPrivateKey`. Reaching into subclass-specific fields via `as any` breaks encapsulation and misses `CWebCryptoAESCBCProvider._cachedEncKey`.

---

## 2. Scope & Requirements

- Introduce typed protected virtual hook(s) on AEncryptionProvider for resolving cached/asymmetric fallback key material.
- Implement overrides in relevant subclasses and remove (this as any) casts from AEncryptionProvider.ts.

---

## 3. Notes

Follow-up architectural polish identified during DEBT-053 review. Non-blocking minor cleanup.

---

## 4. Acceptance Criteria

- [ ] Add protected hook(s) on AEncryptionProvider (e.g., _getActiveDecryptionKey and/or _getDefaultFallbackKey) so base class metadata validation and key resolution never read subclass private/cached properties via (this as any).
- [ ] Override the hook(s) cleanly in CRSAEncryptionProvider, CECDHEncryptionProvider, CWebCryptoEncryptionProvider, CWebCryptoAESCBCProvider (exposing _cachedEncKey when applicable), and CNodeCryptoEncryptionProvider.
- [ ] Verify zero (this as any)._cachedKey, (this as any).privateKey, or (this as any).recipientPrivateKey references remain in AEncryptionProvider.ts.
- [ ] Verify npm run ai:test and npm run ai:check pass cleanly.
