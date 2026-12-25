# [TASK-193-19] Eliminate no-explicit-any in @katlux/providers EncryptionProvider core ciphers and helpers

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-12, TASK-193-17
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:23.114Z
- **Updated**: 2026-12-10
- **Closed At**: 2026-12-10T12:21:11.623Z

---

## 1. Objective

Resolve the 212 @typescript-eslint/no-explicit-any warnings across 13 top-level files in packages/katlux-providers/services/EncryptionProvider (AEncryptionProvider, CECDHEncryptionProvider, CKeyManager, CNodeCryptoEncryptionProvider, CRSAEncryptionProvider, CWebCryptoAESCBCProvider, CWebCryptoEncryptionProvider, CWebCryptoStreamCipher, encryptionFactory, cryptoUtils, encryptionHelpers, nodeCryptoHelpers, and index).

---

## 2. Scope & Requirements

packages/katlux-providers/services/EncryptionProvider top-level provider classes and crypto helpers (13 files)

---

## 3. Acceptance Criteria

- [x] Replace unintended explicit any usages in AEncryptionProvider and concrete C* encryption provider/cipher classes (8 files)
- [x] Replace unintended explicit any usages in encryptionFactory, cryptoUtils, encryptionHelpers, nodeCryptoHelpers, and index (5 files)
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
