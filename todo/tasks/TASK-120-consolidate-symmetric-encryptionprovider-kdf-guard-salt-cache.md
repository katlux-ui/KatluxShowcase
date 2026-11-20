# [TASK-120] Consolidate Symmetric EncryptionProvider KDF Guard & Salt Cache

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Refactor / Architecture`
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T21:44:19.394Z

---

## 1. Objective

Subtask 3 of DEBT-053. CWebCryptoEncryptionProvider, CWebCryptoAESCBCProvider, and CNodeCryptoEncryptionProvider each re-implement _assertKdfAllowed, _decryptSaltCache LRU eviction (100-entry cap), and acquireSaltDerivationSlot wrapping.

---

## 2. Scope & Requirements

Consolidate symmetric KDF validation, salt LRU caching, and salt derivation budget acquisition across the 3 symmetric providers.

---

## 3. Acceptance Criteria

- [ ] Extract shared PBKDF2/HKDF/none KDF guard (_assertKdfAllowed) into a shared symmetric helper or base class.
- [ ] Extract shared LRU _decryptSaltCache management (100-entry cap) and acquireSaltDerivationSlot wrapping.
- [ ] Update CWebCryptoEncryptionProvider, CWebCryptoAESCBCProvider, and CNodeCryptoEncryptionProvider to use the shared helpers.
- [ ] Verify zero regressions across symmetric encryption test suites and npm run ai:check.
