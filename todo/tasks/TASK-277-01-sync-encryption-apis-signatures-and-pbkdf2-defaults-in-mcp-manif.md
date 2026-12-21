# [TASK-277-01] Sync encryption APIs, signatures, and PBKDF2 defaults in MCP manifests

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/mcp-helper` (`packages/katlux-mcp-helper/**`)
- **Type**: `Documentation`
- **Assignee**: Unassigned
- **Created At**: 2026-12-19T15:56:13.460Z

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

## 3. Acceptance Criteria

- [ ] types.manifest.json updates stale 310,000 PBKDF2 default references to 600,000
- [ ] encryption.manifest.json moves baseAad/aadFields/strict/onDecryptError/info out of cipher constructor options and removes the claim that hmacKey defaults to encryption key
- [ ] encryption.manifest.json and providersManifest.mjs fix generateAccountDataKey, keypair generator, dataprovider, and batchMigration recipes and signatures
- [ ] Manifests rebuilt cleanly via npm --workspace=@katlux/mcp-helper run build:manifests and npm run ai:check / npm run ai:test pass
