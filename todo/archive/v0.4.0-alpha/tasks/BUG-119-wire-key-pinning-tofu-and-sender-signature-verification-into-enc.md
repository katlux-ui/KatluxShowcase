# [BUG-119] Wire Key Pinning (TOFU) and Sender Signature Verification into Encryption and Provider Flows

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`, `packages/katlux-providers/services/RequestProvider/**`)
- **Type**: `Bugfix / Security`
- **Related Tasks**: TASK-079, BUG-098
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Split from BUG-098 (findings m8 & m9): `CKeyPinningStore` (`CMemoryKeyPinningStore`, `CLocalStorageKeyPinningStore`, `CIndexedDBKeyPinningStore`) and `CKeyManager.verifyAndPinKey` are completely unwired standalone utilities and are not integrated into `CRSAEncryptionProvider`, `CECDHEncryptionProvider`, `IEncryptionContext`, `IProviderEncryptionOptions`, `RequestProvider`, or `DataProvider`. Optional asymmetric sender signature verification is also not wired into RSA/ECDH envelope flows.

---

## 2. Scope & Requirements

- Wire `pinningStore` / `verifyAndPinKey` and optional sender signature verification into `IEncryptionContext`, `IProviderEncryptionOptions`, `CRSAEncryptionProvider`, `CECDHEncryptionProvider`, `RequestProvider`, and `DataProvider`.

---

## 3. Acceptance Criteria

- [x] Wire `pinningStore`, `pinEntityId`, and `pinningOptions` into `IEncryptionContext` and `IProviderEncryptionOptions`.
- [x] Execute `CKeyManager.verifyAndPinKey` TOFU key pinning verification in `CRSAEncryptionProvider` and `CECDHEncryptionProvider` when `pinningStore` is configured.
- [x] Pass pinning options through `RequestProvider` and `DataProvider` encryption context builders.
- [x] Support optional sender signature verification for RSA/ECDH envelopes.
