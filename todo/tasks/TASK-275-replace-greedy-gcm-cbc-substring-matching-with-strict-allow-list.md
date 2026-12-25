# [TASK-275] Replace greedy GCM/CBC substring matching with strict allow-list in EncryptionProviderFactory

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/encryptionFactory.ts`)
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-12-18T19:29:45.569Z
- **Updated**: 2026-12-25
- **Closed At**: 2026-12-25T15:52:51.524Z

---

## 1. Objective

In `encryptionFactory.ts` (L127-L140), `EncryptionProviderFactory.create` uses greedy substring checks (`alg.includes('CBC')`, `alg.includes('GCM')`) after matching canonical `RSA-OAEP*` and `ECDH` / `ECDH-P-*` / `ECDH+*` prefixes. Non-canonical dynamic algorithm strings such as `'ECDH-ES+AES-GCM'`, `'ECDH-P256+AES-GCM'` (missing hyphen after `P`), `'RSA+AES-GCM'`, or `'X25519+AES-GCM'` still match `alg.includes('GCM')` and get silently routed to symmetric `CWebCryptoEncryptionProvider` instead of failing closed as unsupported algorithms.

---

## 2. Scope & Requirements

- Replace greedy `alg.includes('CBC')` / `alg.includes('GCM')` fallbacks in `packages/katlux-providers/services/EncryptionProvider/encryptionFactory.ts` with explicit allow-list matching for supported `TAesGcmAlgorithm` and `TAesCbcAlgorithm` identifiers (mirroring `packages/katlux-providers/services/types/encryption/algorithms.ts`).
- Ensure unrecognized or non-canonical hybrid/asymmetric algorithm strings throw `[createEncryptionProvider] Unsupported algorithm` instead of silently dispatching to symmetric providers.
- Add dual-case unit tests in `packages/katlux-providers/tests/EncryptionProvider/encryptionFactory.spec.ts` covering both canonical algorithm identifiers and rejection of non-canonical strings like `'ECDH-ES+AES-GCM'`, `'ECDH-P256+AES-GCM'`, `'RSA+AES-GCM'`, and `'X25519+AES-GCM'`.

---

## 3. Notes

Replaced greedy substring (`includes('CBC')`, `includes('GCM')`) and prefix (`startsWith`) matching in `packages/katlux-providers/services/EncryptionProvider/encryptionFactory.ts` with compile-time-verified `ReadonlySet<string>` allow-lists (`AES_GCM_ALGORITHMS`, `AES_CBC_ALGORITHMS`, `NODE_CRYPTO_ALGORITHMS`, `RSA_ALGORITHMS`, `ECDH_ALGORITHMS`) mirroring `packages/katlux-providers/services/types/encryption/algorithms.ts`. Added dual-case unit tests in `packages/katlux-providers/tests/EncryptionProvider/encryptionFactory.spec.ts` and synced showcase docs (`EncryptionProviderFactory.vue`), MCP manifests (`providersManifest.mjs` + `build:manifests`), and provider skill docs (`encryption-threat-model.md`). Verification: `npm --workspace=@katlux/mcp-helper run build:manifests` succeeded; `npm run ai:test` passed (528 files / 3917 tests); `npm run ai:check` passed across all 13 monorepo targets (0 errors).

---

## 4. Acceptance Criteria

- [x] Non-canonical hybrid/asymmetric algorithm strings containing 'GCM' or 'CBC' (e.g. 'ECDH-ES+AES-GCM', 'ECDH-P256+AES-GCM', 'RSA+AES-GCM', 'X25519+AES-GCM') are never silently routed to symmetric AES-GCM/AES-CBC
- [x] Strict allow-list matching routes only recognized AES-GCM/AES-CBC identifiers to symmetric providers and throws Unsupported algorithm for unrecognized strings
- [x] Dual-case unit tests added to encryptionFactory.spec.ts covering all canonical algorithms and rejecting non-canonical hybrid strings
- [x] npm run ai:test and npm run ai:check pass cleanly
