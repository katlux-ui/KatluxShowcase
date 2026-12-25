# [TASK-277-01] Sync encryption APIs, signatures, and PBKDF2 defaults in MCP manifests

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/mcp-helper` (`packages/katlux-mcp-helper/**`)
- **Type**: `Documentation`
- **Parent Task**: `TASK-277`
- **Assignee**: Unassigned
- **Created At**: 2026-12-19T15:56:13.460Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T02:28:11.272Z

---

## 1. Objective

MCP manifests in `@katlux/mcp-helper` still contain stale or incorrect encryption documentation that contradicts the implementation:
- `packages/katlux-mcp-helper/src/data/types.manifest.json` (L299, L309, L319): still states PBKDF2 `kdfIterations` defaults to `310,000` (code default is `600,000`).
- `packages/katlux-mcp-helper/src/data/encryption.manifest.json` (L56-L60, L95, L175-L179): lists per-call options (`baseAad`, `aadFields`, `strict`, `onDecryptError`, `info`) as cipher constructor options.
- `encryption.manifest.json` (L150): still says `hmacKey` "defaults to encryption key".
- `encryption.manifest.json` (L108, L134, L213, L229, L236, L266, L283): calls non-existent `CKeyManager.generateKeyPair(...)`, uses wrong `generateAccountDataKey({ extractable: false })` signature (which also fails `wrapAccountKeyForUser` export), omits `hmacKey` + `blindIndexFields` in `dataprovider` example, and omits `tokenVersion` / `blindIndex.version` in `batchMigration` example.
- `packages/katlux-mcp-helper/scripts/manifests/providersManifest.mjs` (L511): wraps a default non-extractable `generateAccountDataKey()` call.

---

## 2. Scope & Requirements

- Update `packages/katlux-mcp-helper/src/data/encryption.manifest.json` and `packages/katlux-mcp-helper/src/data/types.manifest.json`.
- Update `packages/katlux-mcp-helper/scripts/manifests/providersManifest.mjs` (extractable flag in `generateAccountDataKey` recipe).
- Rebuild generated manifests with `npm --workspace=@katlux/mcp-helper run build:manifests`.

---

## 3. Notes

Updated types.manifest.json PBKDF2 defaults (310,000 -> 600,000), moved per-call options (strict, aadFields, baseAad, onDecryptError, info) into perCallOptions in encryption.manifest.json and surfaced perCallOptions in getEncryption.ts, removed the stale hmacKey default claim, fixed CKeyManager method signatures and recipes (generateAccountDataKey(256, true), generateRSAKeyPair, generateECDHKeyPair, wrapAccountKeyForUser, unwrapAccountKeyForUser) in encryption.manifest.json and providersManifest.mjs, added hmacKey + blindIndexFields to dataprovider example, and added tokenVersion + blindIndex.version to batchMigration example. Verified via:
- npm --workspace=@katlux/mcp-helper run build:manifests (succeeded)
- npm run ai:check (0 errors across all 13 monorepo targets)
- npm run ai:test (523 passed (523) | 3840 passed (3840))

---

## 4. Acceptance Criteria

- [x] types.manifest.json updates stale 310,000 PBKDF2 default references to 600,000
- [x] encryption.manifest.json moves baseAad/aadFields/strict/onDecryptError/info out of cipher constructor options and removes the claim that hmacKey defaults to encryption key
- [x] encryption.manifest.json and providersManifest.mjs fix generateAccountDataKey, keypair generator, dataprovider, and batchMigration recipes and signatures
- [x] Manifests rebuilt cleanly via npm --workspace=@katlux/mcp-helper run build:manifests and npm run ai:check / npm run ai:test pass
