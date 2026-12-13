# [TASK-236] Return PBKDF2 iterations from CKeyManager derivations and support legacy 310k blind-index key migration

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Parent Task**: `TASK-250` (This task is a subtask of TASK-250.)
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/keyManager/**`)
- **Type**: `Feature`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:20:25.040Z
- **Updated**: 2026-12-13

---

## 1. Objective

Raising DEFAULT_PBKDF2_ITERATIONS from 310,000 to 600,000 broke formats that do not record PBKDF2 iteration counts alongside their salt or key configuration:\n1. CKeyManager.deriveKey() and CKeyManager.deriveAuthAndEncryptionKeys() return only { key, salt } / { authKey, encryptionKey, salt } without exposing the effective iterations count, making it easy for callers who store only salt to silently break on default iteration upgrades.\n2. Passphrase-based blind index HMAC keys (CKeyManager.deriveBlindIndexHmacKey / CSearchIndex / computeBlindIndex) default to 600,000 iterations, causing previously indexed databases built under the 310,000 default to stop matching unless callers manually pin kdfIterations: 310_000, with no per-key kdfIterations support on IBlindIndexKeyring for zero-downtime search-only -> active migration.

---

## 2. Scope & Requirements

- packages/katlux-providers/services/EncryptionProvider/keyManager/keyDerivation.ts and services/types/encryption/ — include iterations in deriveKey (PBKDF2) and deriveAuthAndEncryptionKeys return payloads
- packages/katlux-providers/services/EncryptionProvider/keyManager/keySignatures.ts, blindIndexKeyring.ts, and services/types/encryption/search.ts — support optional per-entry kdfIterations on IBlindIndexKeyring entries so legacy 310k search-only passphrase keys can coexist with 600k active keys during re-indexing
- packages/katlux-providers/tests/ — add tests for returned iterations metadata and 310k -> 600k passphrase blind-index keyring migration
- Update affected showcase docs, MCP manifests, and .agents/skills/katlux-providers/providers/encryption-key-management.md & encryption-searchable.md

---

## 3. Acceptance Criteria

- [ ] CKeyManager.deriveKey() (for PBKDF2) and CKeyManager.deriveAuthAndEncryptionKeys() include the resolved iterations count in their return objects alongside salt without breaking existing callers
- [ ] IBlindIndexKeyring entries (and/or passphrase-backed blind index keys) support an explicit per-key kdfIterations option so 310,000-derived legacy keys can coexist in search-only status alongside 600,000 active keys during zero-downtime migration
- [ ] deriveBlindIndexHmacKey, CSearchIndex, and rewriteEncryptedFilters honor per-entry kdfIterations while enforcing [MIN_PBKDF2_ITERATIONS, maxAllowedIterations] without silent clamping
- [ ] Unit and integration tests verify returned iterations metadata on deriveKey/deriveAuthAndEncryptionKeys and multi-era blind-index search/migration from 310,000-iteration passphrase keys to 600,000-iteration keys
- [ ] Showcase docs, MCP manifests (npm --workspace=@katlux/mcp-helper run build:manifests), and .agents/skills/katlux-providers/providers/encryption-key-management.md + encryption-searchable.md document persisting iterations alongside salt and migrating legacy 310k passphrase blind indexes; npm run ai:test and npm run ai:check pass
