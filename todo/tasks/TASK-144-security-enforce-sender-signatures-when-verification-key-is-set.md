# [TASK-144] SECURITY: Enforce sender signatures when verification key is set and strengthen key pinning identity

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: providers
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:45:38.615Z
- **Updated**: 2026-11-26
- **Closed At**: 2026-11-26T19:40:28.454Z

---

## 1. Objective

Sender signature verification is advisory-only by default, and key pinning identity is weak:
1. Even when a verification key is defined, unsigned envelopes or envelopes with stripped signatures are accepted—even under `strict` mode. Only `requireSenderSignature: true` rejects them.
2. The signature does not cover the `AAD` value, recipient, or freshness.
3. Key pinning only runs on the encryption path; because the identity defaults to `kid || 'default'`, any party that can choose `kid` receives "trust on first use" (TOFU) every time.
4. If no pinning store is configured, key pinning is silently disabled.

---

## 2. Scope & Requirements

`encryptionHelpers.ts:716-795`

---

## 3. Notes

Wave 1 (Unified Crypto Core) — Enforces safe-by-default verification and explicit pinEntityId identity binding.

---

## 4. Acceptance Criteria

- [x] Treat sender signature as mandatory whenever a verification key is configured (do not allow unsigned/stripped envelopes by default).
- [x] Include AAD, recipient, and freshness in the signed payload.
- [x] Require pinEntityId for key pinning rather than defaulting to kid || 'default', and avoid silently disabling pinning when a store is expected.
- [x] Fail closed by default: configuring senderVerifyPublicKey automatically enforces signature verification without requiring requireSenderSignature: true, and supplying key-pinning options without a backing store throws an explicit configuration error.
