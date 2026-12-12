# [TASK-210] SECURITY: Enforce KDF iteration floor on write and respect constructor kdfIterations

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `@katlux/providers`
- **Type**: `Security`
- **Related Tasks**: TASK-141
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:13:35.121Z
- **Updated**: 2026-12-11
- **Closed At**: 2026-12-11T10:05:37.174Z

---

## 1. Objective

Two KDF policy enforcement bugs exist in encryption providers: (1) `kdfIterations` passed to the constructor is ignored in WebCrypto GCM and Node providers when `kdf` is omitted (e.g., Cloudflare Workers configured with 100,000 still run 600,000). (2) Lower-bound iteration counts are silently clamped and `CWebCryptoStreamCipher` accepts `kdfIterations: 1` when writing.

---

## 2. Scope & Requirements

- CWebCryptoEncryptionProvider.ts (around line 104)
- CNodeCryptoEncryptionProvider.ts (around line 100)
- CWebCryptoStreamCipher.ts (around lines 120-124)

---

## 3. Notes

Replaces draft TASK-145. Dropped pre-opensource 310k->600k legacy fallback (Security #1) and moving showcase's Cloudflare 10ms demo fixture into the library.

---

## 4. Notes

Wave 1 (Unified Crypto Core) — Coordinate with `TASK-141` to unify KDF iteration validation and Edge runtime (`workerd` 100k PBKDF2 ceiling) compatibility.

---

## 5. Acceptance Criteria

- [x] Respect constructor kdfIterations in WebCrypto GCM and Node encryption providers even when kdf is omitted
- [x] Reject below-minimum kdfIterations (e.g. kdfIterations: 1) on write across encryption providers and CWebCryptoStreamCipher instead of silently clamping
- [x] Add dual-case unit tests covering explicit valid kdfIterations (e.g. 100_000) and rejected low values
- [x] Share the unified KDF floor/ceiling validator with TASK-141 (fixing CWebCryptoEncryptionProvider.ts:104 where omitted options.kdf skipped _kdfOptions) so Edge/Workers kdfIterations (e.g. 100_000) work reliably without clamping weak values.
