# [TASK-082] Parametric PBKDF2 kdfIterations (Default 310,000) and Cloud/Edge Runtime Warnings

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`), `@katlux/mcp-helper` (`packages/katlux-mcp-helper/**`), `.agents/skills/katlux-providers/**`, `apps/showcase/**`
- **Type**: `Feature`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Updated**: 2026-11-18

---

## 1. Objective

PBKDF2 key derivation in `CKeyManager.deriveBlindIndexHmacKey` and `CSearchIndex` is hardcoded to `310,000` iterations (OWASP recommendation). While client-side E2EE executes in the browser without issue, serverless/edge environments such as Cloudflare Workers (`workerd`) enforce a hard limit of `100,000` PBKDF2 iterations in `crypto.subtle` and throw `NotSupportedError` when server-side endpoints (like `/api/encryptedDataList`) derive keys using the default `310,000` iterations.

---

## 2. Scope & Requirements

- 1. **Parametric `kdfIterations` (Default: `310,000`)**: Expose `kdfIterations?: number` across `CKeyManager.deriveBlindIndexHmacKey`, `ISearchIndexOptions` (`CSearchIndex`), `IBlindIndexOptions`, and `IProviderEncryptionOptions` (forwarded by `AEncryptedClientProvider._initSearchIndex()`), keeping `310_000` as the default while scoping `_bidxHmacKeyCache` by `${resolvedKey}:${targetIterations}`.
- 2. **Cloudflare Showcase Endpoint Compatibility**: Update `apps/showcase/server/api/encryptedDataList.get.ts` to pass `kdfIterations: 100_000` to `CSearchIndex` (alongside `kdf: 'hkdf'` on `CWebCryptoEncryptionProvider`) so server-side mock record generation works on Cloudflare Workers.
- 3. **Documentation, Skills & MCP Cloud Environment Warnings**: Add clear documentation and warnings in Showcase docs, `.agents/skills/katlux-providers/**`, and MCP encryption manifests/tools stating that while `310,000` is the default for browser E2EE, certain cloud/edge environments (such as Cloudflare Workers) cap PBKDF2 at `100,000` iterations and will fail on the server unless `kdfIterations` is lowered (e.g., `100,000`).

---

## 3. Acceptance Criteria

- [x] Add `kdfIterations` option (default: `310_000`) to `CKeyManager.deriveBlindIndexHmacKey`, `ISearchIndexOptions` (`CSearchIndex`), `IBlindIndexOptions`, and `IProviderEncryptionOptions`, forwarding `this.encryption.kdfIterations` in `AEncryptedClientProvider._initSearchIndex()`.
- [x] Include `targetIterations` in `_bidxHmacKeyCache` cache key (`${resolvedKey}:${targetIterations}`) in `keySignatures.ts` so different iteration counts for the same passphrase do not collide in cache.
- [x] Configure `apps/showcase/server/api/encryptedDataList.get.ts` with Cloudflare-compatible settings (`kdfIterations: 100_000` on `CSearchIndex` and `kdf: 'hkdf'` / `kdfIterations: 100_000` on `CWebCryptoEncryptionProvider`) so server-side demo data generation succeeds on Cloudflare Workers.
- [x] Add unit tests verifying custom `kdfIterations` (e.g. `100_000` vs default `310_000`) across `CKeyManager.deriveBlindIndexHmacKey`, `CSearchIndex`, and `AEncryptedClientProvider`.
- [x] Document `kdfIterations` (default `310,000`) and add explicit edge/serverless environment warnings (e.g., Cloudflare Workers' `100,000` WebCrypto PBKDF2 hard cap requiring `kdfIterations: 100_000` when deriving keys on the server) across showcase documentation (`apps/showcase/**`), `.agents/skills/katlux-providers/**`, and MCP tools (`@katlux/mcp-helper` / `@katlux/mcp-core`).
