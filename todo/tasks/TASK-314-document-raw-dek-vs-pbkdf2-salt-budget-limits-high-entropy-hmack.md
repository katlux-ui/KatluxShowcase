# [TASK-314] Document raw DEK vs PBKDF2 salt-budget limits, high-entropy hmacKey requirement, and GCM rotation bounds (docs, skills, MCP)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: docs (`apps/showcase/pages/**`, `packages/katlux-mcp-helper/**`, `.agents/skills/**`)
- **Type**: `Documentation`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T22:43:12.827Z
- **Updated**: 2026-12-26
- **Closed At**: 2026-12-26T00:37:09.246Z

---

## 1. Objective

Passing a passphrase string with `kdf: 'pbkdf2'` directly to row or datatable field encryption causes every new provider instance (browser sessions, serverless cold starts, or `perRowSalt: true` migrations) to generate a distinct random 16-byte KDF salt. Once a dataset accumulates rows written across more than 5 sessions in `strict: true` mode (or more than 20 in non-strict mode), decrypting a single 25–50 row datatable page hits the batch PBKDF2 DoS guard (`DEFAULT_MAX_SALT_DERIVATIONS` -> `ERR_KDF_SALT_LIMIT_EXCEEDED`) and incurs multi-second CPU latency deriving millions of PBKDF2 rounds. Several current quick-start snippets show `key: process.env.DATA_KEY, kdf: 'pbkdf2'` for record encryption, which can mislead developers and AI agents into hitting this trap. Additionally, deterministic blind-index derivation from a string `hmacKey` uses a global static salt (`katlux-blind-index-salt-v1`), meaning a weak human passphrase used as `hmacKey` is vulnerable to offline dictionary attacks if a database dump leaks, and symmetric AES-GCM DEKs require rotation guidance before reaching the NIST SP 800-38D $2^{32}$ random-IV invocation bound.

---

## 2. Scope & Requirements

- Update encryption recipes and guidance to distinguish Key Encryption Keys (KEKs derived via PBKDF2 from user passphrases using `CKeyManager.deriveAuthAndEncryptionKeys`) from Data Encryption Keys (raw 32-byte `Uint8Array`/`Buffer` or unwrapped non-extractable `CryptoKey` ADEKs used for row, field, and datatable encryption).
- Document `maxSaltDerivations` / `ERR_KDF_SALT_LIMIT_EXCEEDED` behavior (default 5 distinct PBKDF2 salts per batch in `strict: true`, 20 in non-strict) and why multi-session or serverless passphrase row encryption triggers it.
- Document that `hmacKey` must always be a high-entropy 256-bit cryptographically random secret (never a human-chosen password) because deterministic string `hmacKey` derivation uses a constant domain salt (`katlux-blind-index-salt-v1`).
- Document AES-GCM 96-bit random IV rotation guidance (rotate symmetric DEKs via keyrings and `reencryptDataset` well before $2^{32}$ / ~4.29 billion field encryptions per key per NIST SP 800-38D).
- Update affected showcase documentation pages under `apps/showcase/pages/**` (symmetric encryption, field-level encryption, and `IProviderEncryptionOptions` pages).
- Update affected MCP helper manifests under `packages/katlux-mcp-helper/scripts/manifests/**` and rebuild generated MCP data with `npm --workspace=@katlux/mcp-helper run build:manifests`.
- Update affected skill files under `.agents/skills/katlux-providers/**` (`encryption.md`, `encryption-symmetric.md`, `encryption-field-level.md`, `encryption-threat-model.md`).
- Do not mention internal task, bug, debt, or RFC IDs or `todo/` paths in any public documentation, manifest, skill, or test file.

---

## 3. Notes

Updated showcase docs (CWebCryptoEncryptionProvider, CNodeCryptoEncryptionProvider, EncryptionProviderFactory, EEncryptionAlgorithm, IProviderEncryptionOptions, IKDFOptions, blind-index-search, EncryptionLocalProvidersTab), MCP manifests (providersManifest.mjs, composablesManifest.mjs, encryption.manifest.json + rebuilt generated manifests via `npm --workspace=@katlux/mcp-helper run build:manifests`), and katlux-providers skill files (encryption.md, encryption-symmetric.md, encryption-field-level.md, encryption-threat-model.md). Verified with `npm run ai:check` (0 errors across all 13 targets) and `npx vitest run tests/pages/providers.test.ts packages/katlux-providers/tests/EncryptionProvider/TASK-134-key-validation-and-routing.spec.ts` (25/25 passed).

---

## 4. Acceptance Criteria

- [x] Quick-start and row/datatable encryption recipes across showcase pages, MCP manifests, and skill files recommend raw 32-byte binary DEKs/ADEKs (Uint8Array, Buffer, or unwrapped CryptoKey) for record encryption and reserve PBKDF2 for user-passphrase KEK derivation
- [x] Docs, skills, and MCP manifests explain the batch PBKDF2 salt-derivation DoS budget (DEFAULT_MAX_SALT_DERIVATIONS = 5 in strict mode, 20 in non-strict mode, ERR_KDF_SALT_LIMIT_EXCEEDED) and how multi-session/serverless passphrase salts trigger it on datatable pages
- [x] Docs, skills, and MCP manifests state that blind-index hmacKey must be a cryptographically random 256-bit secret (not a human passphrase) due to deterministic static-salt derivation, and document the AES-GCM 2^32 (~4.29B) invocation rotation bound per symmetric DEK
- [x] MCP manifests are rebuilt cleanly via npm --workspace=@katlux/mcp-helper run build:manifests
- [x] No internal task/bug/debt/RFC IDs or todo/ paths appear in any public documentation, manifest, skill, or test file
- [x] npm run ai:check passes
