# [TASK-141] SECURITY: Reject saltless PBKDF2/HKDF envelopes and prevent cache poisoning / iteration downgrade

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: providers
- **Related Tasks**: TASK-210
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:45:36.529Z
- **Updated**: 2026-11-26
- **Closed At**: 2026-11-26T18:21:45.006Z

---

## 1. Objective

A saltless PBKDF2 envelope (`{ kdf: 'PBKDF2', iter: 1 }`) downgrades subsequent writes to 1,000 iterations and bypasses the salt budget.

When decrypting a saltless envelope containing `{ kdf: 'PBKDF2', iter: 1 }`:
1. The key is derived using a random salt and `iter` clamped to the minimum bound of `1,000` iterations.
2. The derived result is written into the provider's primary key cache.
3. Even though decryption fails, every subsequent `encrypt` call reuses the cached entry and writes `iter: 1000`.
4. Reproduced in both WebCrypto and Node, with `strict` enabled and disabled, with a keyring, and even when `kdfIterations: 600000` is explicitly passed to the constructor (CBC is unaffected).
5. Because the salt budget added on Nov 10 only counts salts, saltless envelopes with varying iteration counts bypass the limit.

---

## 2. Scope & Requirements

`CWebCryptoEncryptionProvider.ts:222-236, 263-289, 471-487`, `CNodeCryptoEncryptionProvider.ts:288-300, 335-349`, `cryptoUtils.ts:358, 462-549`

---

## 3. Notes

Wave 1 (Unified Crypto Core) — Coordinate directly with TASK-210 so KDF validation and write-vs-read key cache isolation are implemented once in a shared module.

---

## 4. Acceptance Criteria

- [x] Reject saltless PBKDF2/HKDF envelopes.
- [x] Never populate the encryption key cache from the decryption path.
- [x] Enforce the minimum iteration count when reading/decrypting envelopes.
- [x] Ensure salt budget cannot be bypassed via saltless envelopes.
- [x] Isolate outbound encryption key caches strictly from inbound decryption salt/key caches and share one unified KDF floor/ceiling/salt validator with TASK-210 across all providers, stream cipher, and reencryptKeyring.
