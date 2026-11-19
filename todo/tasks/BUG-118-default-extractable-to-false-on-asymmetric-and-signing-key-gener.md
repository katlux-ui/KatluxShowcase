# [BUG-118] Default extractable to false on Asymmetric and Signing Key Generation Helpers

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Bugfix / Security`
- **Related Tasks**: TASK-079, BUG-098
- **Assignee**: Unassigned

---

## 1. Objective

Split from BUG-098 (finding m7): While `CKeyManager.generateAESKey`, `generateRSAKeyPair`, and `generateECDHKeyPair` now default to `extractable = false`, `CRSAEncryptionProvider.generateKeyPair` (`CRSAEncryptionProvider.ts:116-118`) and `CECDHEncryptionProvider.generateKeyPair` (`CECDHEncryptionProvider.ts:134-136`) still hardcode `extractable = true` without an override parameter, and `CKeyManager.generateSigningKeyPair` / `generateECDSAKeyPair` (`keySignatures.ts:27, 50`) still default to `extractable: boolean = true`.

---

## 2. Scope & Requirements

- Default `extractable: boolean = false` in `CRSAEncryptionProvider.generateKeyPair`, `CECDHEncryptionProvider.generateKeyPair`, `CKeyManager.generateSigningKeyPair`, and `CKeyManager.generateECDSAKeyPair`.

---

## 3. Acceptance Criteria

- [ ] Change default `extractable` parameter to `false` (and expose an explicit override parameter where missing) on `CRSAEncryptionProvider.generateKeyPair` (`CRSAEncryptionProvider.ts:116-118`) and `CECDHEncryptionProvider.generateKeyPair` (`CECDHEncryptionProvider.ts:134-136`).
- [ ] Change default `extractable` parameter to `false` on `CKeyManager.generateSigningKeyPair` and `CKeyManager.generateECDSAKeyPair` (`keySignatures.ts:27, 50`).
- [ ] Update or add unit tests verifying non-extractable default behavior and explicit `extractable: true` opt-in.
