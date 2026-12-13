# [TASK-237] Add library-level edge/Cloudflare Workers PBKDF2 runtime limit handling and edge KDF constant in @katlux/providers

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Parent Task**: `TASK-250` (This task is a subtask of TASK-250.)
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Feature`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:20:25.222Z
- **Updated**: 2026-12-13

---

## 1. Objective

The prior Cloudflare Workers 10 ms CPU limit fix only replaced showcase server API data generation with a precomputed fixture file (apps/showcase/server/utils/encryptedDatatableFixture.ts) rather than providing library-level support in @katlux/providers.\nWhile constructor kdfIterations is now respected when kdf is omitted, callers deploying @katlux/providers on Cloudflare Workers (where WebCrypto PBKDF2 is hard-capped at 100,000 iterations and free-tier CPU is 10 ms) still hit raw opaque NotSupportedError failures under default settings with no library-level error classification or exported edge KDF preset/constant.

---

## 2. Scope & Requirements

- packages/katlux-providers/services/EncryptionProvider/cryptoUtils.ts, CWebCryptoEncryptionProvider.ts, CWebCryptoAESCBCProvider.ts, CWebCryptoStreamCipher.ts, keyManager/keyDerivation.ts, keyManager/keySignatures.ts — export EDGE_PBKDF2_ITERATIONS (100_000) and wrap WebCrypto PBKDF2 NotSupportedError above 100k with an actionable coded error (ERR_KDF_RUNTIME_LIMIT_EXCEEDED)
- packages/katlux-providers/tests/ — add unit tests simulating workerd NotSupportedError when iterations > 100_000 and verifying EDGE_PBKDF2_ITERATIONS / HKDF / raw-key paths
- Update showcase docs, MCP manifests, and encryption skill docs

---

## 3. Acceptance Criteria

- [ ] WebCrypto PBKDF2 derivation calls in @katlux/providers catch runtime iteration-cap NotSupportedError failures (e.g. Cloudflare Workers 100,000-iteration limit) and throw an actionable coded error (e.g. ERR_KDF_RUNTIME_LIMIT_EXCEEDED) recommending kdfIterations: 100_000, kdf: 'hkdf', or a raw 32-byte key / CryptoKey
- [ ] Provide an explicit library-level edge/worker configuration helper or preset constant (e.g. EDGE_PBKDF2_ITERATIONS = 100_000) exported from @katlux/providers without silently lowering the 600,000 default for browser E2EE
- [ ] Tests simulate Cloudflare Workers NotSupportedError (> 100,000 PBKDF2 iterations) across CWebCryptoEncryptionProvider, CWebCryptoAESCBCProvider, CWebCryptoStreamCipher, and CKeyManager and verify both the actionable error and the 100,000 / HKDF / raw-key paths
- [ ] Showcase docs, MCP manifests (npm --workspace=@katlux/mcp-helper run build:manifests), and encryption skill docs reference the library-level helper and error code; npm run ai:test and npm run ai:check pass
