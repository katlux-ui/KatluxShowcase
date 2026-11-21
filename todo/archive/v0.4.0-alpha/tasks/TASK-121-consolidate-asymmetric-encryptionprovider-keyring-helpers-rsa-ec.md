# [TASK-121] Consolidate Asymmetric EncryptionProvider Keyring Helpers (RSA & ECDH)

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Refactor / Architecture`
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T21:44:20.923Z
- **Updated**: 2026-11-20
- **Closed At**: 2026-11-20T23:19:09.209Z

---

## 1. Objective

Subtask 4 of DEBT-053. CRSAEncryptionProvider and CECDHEncryptionProvider duplicate _resolvePublicKeyAndKid, _resolvePrivateKeyForDecrypt, and keypair/function resolution logic.

---

## 2. Scope & Requirements

Consolidate asymmetric keyring resolution shared between CRSAEncryptionProvider and CECDHEncryptionProvider.

---

## 3. Acceptance Criteria

- [x] Extract shared asymmetric keyring lookup (_resolvePublicKeyAndKid, _resolvePrivateKeyForDecrypt, keypair/function resolution) into a shared helper or base class.
- [x] Update CRSAEncryptionProvider and CECDHEncryptionProvider to use the shared asymmetric keyring helpers.
- [x] Verify zero regressions across RSA/ECDH encryption test suites and npm run ai:check.
