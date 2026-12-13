# [TASK-237] Document edge/serverless PBKDF2 recommendations in showcase docs, MCP, and skills without a hardcoded limit

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Feature`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:20:25.222Z
- **Updated**: 2026-12-13
- **Closed At**: 2026-12-13T19:21:53.248Z

---

## 1. Objective

Callers on constrained edge runtimes (such as Cloudflare Workers, which caps WebCrypto PBKDF2 at 100,000 iterations) need clear guidance, while developers running their own servers or capable serverless environments must not be restricted by a hardcoded library-level edge iteration cap or preset.

---

## 2. Scope & Requirements

- apps/showcase/pages/providers/interfaces/IKDFOptions.vue, CKeyManager.vue, CWebCryptoEncryptionProvider.vue, IProviderEncryptionOptions.vue, and EncryptionApiReferenceTab.vue — present edge vs standard-server PBKDF2/HKDF guidance as recommendations without a hardcoded limit and align stale 310,000 references to 600,000
- packages/katlux-mcp-helper (providersManifest.mjs, encryption.manifest.json, build:manifests) and encryption skill docs (.agents/skills/katlux-providers/providers/) — document default recommendations for AI agents and custom server/serverless flexibility

---

## 3. Notes

Architecture decision: @katlux/providers intentionally has no hardcoded edge PBKDF2 limit. Showcase docs, MCP manifests, and skill files carry the recommendation so AI uses recommended values by default when developers do not specify custom requirements, while developers with their own servers or capable serverless runtimes can configure what their environment supports.

---

## 4. Acceptance Criteria

- [x] WebCrypto PBKDF2 derivation calls in @katlux/providers catch runtime iteration-cap NotSupportedError failures (e.g. Cloudflare Workers 100,000-iteration limit) and throw an actionable coded error (e.g. ERR_KDF_RUNTIME_LIMIT_EXCEEDED) recommending kdfIterations: 100_000, kdf: 'hkdf', or a raw 32-byte key / CryptoKey
- [x] Provide an explicit library-level edge/worker configuration helper or preset constant (e.g. EDGE_PBKDF2_ITERATIONS = 100_000) exported from @katlux/providers without silently lowering the 600,000 default for browser E2EE
- [x] Tests simulate Cloudflare Workers NotSupportedError (> 100,000 PBKDF2 iterations) across CWebCryptoEncryptionProvider, CWebCryptoAESCBCProvider, CWebCryptoStreamCipher, and CKeyManager and verify both the actionable error and the 100,000 / HKDF / raw-key paths
- [x] Showcase docs, MCP manifests (npm --workspace=@katlux/mcp-helper run build:manifests), and encryption skill docs reference the library-level helper and error code; npm run ai:test and npm run ai:check pass
