# [TASK-147-01] SECURITY: Fix AES-CBC HMAC framing ambiguity and stream cipher raw-key heuristic

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Security`
- **Parent Task**: `TASK-147`
- **Related Tasks**: TASK-134
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T13:59:12.393Z
- **Updated**: 2026-11-26
- **Closed At**: 2026-11-26T20:55:20.154Z

---

## 1. Objective

Two Priority-1 cryptographic boundary vulnerabilities were bundled inside TASK-147:\n1. **AES-CBC HMAC framing ambiguity**: In `CWebCryptoAESCBCProvider.ts`, an envelope created with AAD presented without AAD passes HMAC verification due to unframed concatenation and only fails on PKCS#7 padding.\n2. **Stream cipher raw-key string heuristic**: In `CWebCryptoStreamCipher.ts`, 43-44 character base64-looking strings are heuristically treated as raw 256-bit keys instead of passphrases, silently bypassing PBKDF2 key stretching.

---

## 2. Scope & Requirements

- Canonically length-frame all authenticated components (algorithm/version, IV, ciphertext, and AAD presence + bytes) inside `CWebCryptoAESCBCProvider.ts` HMAC computation.
- Remove string-length base64 guessing in `CWebCryptoStreamCipher.ts` and enforce explicit key types via shared key-material validation.

---

## 3. Acceptance Criteria

- [x] Length-prefix or canonically frame IV, ciphertext, and AAD presence/bytes in AES-CBC HMAC calculation so AAD stripping or addition always fails MAC verification before decryption.
- [x] Remove the 43-44 character base64 raw-key string heuristic in CWebCryptoStreamCipher so string keys always derive via KDF and raw keys require explicit byte/CryptoKey types.
- [x] Delegate key-type validation to the shared strict key-material validator (aligned with TASK-134).
- [x] Add dual-case unit tests covering CBC AAD framing tampering and 43-44 character passphrase PBKDF2 derivation.
