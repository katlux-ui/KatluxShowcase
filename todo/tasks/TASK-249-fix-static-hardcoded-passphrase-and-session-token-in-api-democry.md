# [TASK-249] Fix static hardcoded passphrase and session token in /api/demoCryptoSession

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Parent Task**: `TASK-250` (This task is a subtask of TASK-250.)
- **Component / Package**: `@katlux/showcase` (`apps/showcase/server/api/demoCryptoSession.get.ts`, `apps/showcase/server/utils/demoCrypto.ts`, `apps/showcase/server/api/encryptedDataList.get.ts`)
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T15:00:46.154Z
- **Updated**: 2026-12-13

---

## 1. Objective

Although the demo passphrase was removed from public runtimeConfig and client bundles, `apps/showcase/server/api/demoCryptoSession.get.ts` (lines 16-30) is an unauthenticated GET endpoint that returns the exact same hardcoded static constants (`DEMO_SERVER_PASSPHRASE` and `DEMO_HMAC_KEY` from `apps/showcase/server/utils/demoCrypto.ts`) and sets a fixed static cookie (`katlux-demo-session-v1`), while labeling itself an "Ephemeral session key handshake endpoint". This misleads readers and showcase users into treating a public static secret endpoint as secure ephemeral session key distribution.

---

## 2. Scope & Requirements

- Redesign `apps/showcase/server/api/demoCryptoSession.get.ts` and `apps/showcase/server/utils/demoCrypto.ts` so the showcase either issues genuine per-session ephemeral session tokens/keys or clearly documents and scopes the sandbox demo key exchange without presenting static hardcoded credentials as ephemeral session keys.
- Align `apps/showcase/server/api/encryptedDataList.get.ts` session validation with the updated session mechanism.
- Update unit tests (`apps/showcase/server/api/encryptedDataList.spec.ts` and related showcase demo crypto tests) for positive and negative session cases.

---

## 3. Acceptance Criteria

- [ ] Replace static session cookie token (`DEMO_SESSION_TOKEN`) and misleading "ephemeral session key" behavior in apps/showcase/server/api/demoCryptoSession.get.ts and apps/showcase/server/utils/demoCrypto.ts with either genuine per-session/runtime-ephemeral cryptographic session tokens & key handling or explicit, accurately documented public sandbox demo key generation that does not impersonate authenticated ephemeral key exchange
- [ ] Ensure apps/showcase/server/api/encryptedDataList.get.ts validates the updated session mechanism without leaking row counts or plaintext to unauthenticated callers
- [ ] Remove internal task/bug identifier comments from public showcase files (demoCryptoSession.get.ts and demoCrypto.ts)
- [ ] Update showcase server API tests (apps/showcase/server/api/encryptedDataList.spec.ts and tests/pages/BUG-079-demo-crypto-and-ssr-hydration.test.ts) to cover both valid and rejected session states, and verify `npm run ai:check` and `npm run ai:test` pass
