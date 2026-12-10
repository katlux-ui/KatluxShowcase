# [TASK-193-19] Eliminate no-explicit-any in @katlux/providers EncryptionProvider core ciphers and helpers

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Refactor`
- **Related Tasks**: TASK-193-12, TASK-193-17
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:23.114Z
- **Updated**: 2026-12-10

---

## 1. Objective

Resolve the 212 @typescript-eslint/no-explicit-any warnings across 13 top-level files in packages/katlux-providers/services/EncryptionProvider (AEncryptionProvider, CECDHEncryptionProvider, CKeyManager, CNodeCryptoEncryptionProvider, CRSAEncryptionProvider, CWebCryptoAESCBCProvider, CWebCryptoEncryptionProvider, CWebCryptoStreamCipher, encryptionFactory, cryptoUtils, encryptionHelpers, nodeCryptoHelpers, and index).

---

## 2. Scope & Requirements

packages/katlux-providers/services/EncryptionProvider top-level provider classes and crypto helpers (13 files)

---

## 3. Acceptance Criteria

- [ ] Replace unintended explicit any usages in AEncryptionProvider and concrete C* encryption provider/cipher classes (8 files)
- [ ] Replace unintended explicit any usages in encryptionFactory, cryptoUtils, encryptionHelpers, nodeCryptoHelpers, and index (5 files)
- [ ] Verify npm run ai:check and npm run ai:test pass cleanly
