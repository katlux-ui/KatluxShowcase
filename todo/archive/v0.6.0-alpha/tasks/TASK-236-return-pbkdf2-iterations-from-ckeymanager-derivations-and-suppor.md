# [TASK-236] Return PBKDF2 iterations from CKeyManager derivations

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/keyManager/**`)
- **Type**: `Feature`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:20:25.040Z
- **Updated**: 2026-12-13
- **Closed At**: 2026-12-13T19:07:04.690Z

---

## 1. Objective

Raising DEFAULT_PBKDF2_ITERATIONS from 310,000 to 600,000 exposes a gap when callers do not record PBKDF2 iteration counts alongside their salt: `CKeyManager.deriveKey()` and `CKeyManager.deriveAuthAndEncryptionKeys()` return only `{ key, salt }` / `{ authKey, encryptionKey, salt }` without exposing the effective `iterations` count, making it easy for standalone and provider callers who store only salt to lose track of the derivation parameters. Note: Legacy 310,000-iteration compatibility/migration is explicitly NOT supported.

---

## 2. Scope & Requirements

- packages/katlux-providers/services/EncryptionProvider/keyManager/keyDerivation.ts, CKeyManager.ts, and services/types/encryption/ — include resolved PBKDF2 iterations in deriveKey (for kdf: 'pbkdf2') and deriveAuthAndEncryptionKeys return payloads
- packages/katlux-providers/tests/ — add unit tests for returned iterations metadata on deriveKey and deriveAuthAndEncryptionKeys (default, custom, and HKDF behavior)
- Update affected showcase docs, MCP manifests (npm --workspace=@katlux/mcp-helper run build:manifests), and .agents/skills/katlux-providers/providers/encryption-key-management.md

---

## 3. Notes

Decision: We will not support legacy 310,000-iteration blind-index migration or automatic 310k fallback. Scope is scoped strictly to returning the resolved PBKDF2 `iterations` count from `CKeyManager.deriveKey()` (`kdf: 'pbkdf2'`) and `CKeyManager.deriveAuthAndEncryptionKeys()` so standalone and provider callers can persist `{ salt, iterations }` going forward. `IBlindIndexKeyring` already accepts pre-derived HMAC `CryptoKey`s via `CKeyManager.deriveBlindIndexHmacKey(passphrase, { kdfIterations })` for explicit multi-iteration rotation.

---

## 4. Notes

Decision: We will not support legacy 310,000-iteration blind-index migration or automatic 310k fallback (Option 1). Scope is limited to returning the resolved PBKDF2 `iterations` count from `CKeyManager.deriveKey()` (`kdf: 'pbkdf2'`) and `CKeyManager.deriveAuthAndEncryptionKeys()` so standalone and provider callers can persist `{ salt, iterations }` going forward. `IBlindIndexKeyring` already accepts pre-derived HMAC `CryptoKey`s via `CKeyManager.deriveBlindIndexHmacKey(passphrase, { kdfIterations })` for explicit multi-iteration rotation. Criteria [1]-[2] and the legacy 310k blind-index portions of [3]-[4] are explicitly waived/N/A per this decision.

---

## 5. Acceptance Criteria

- [x] CKeyManager.deriveKey() (for PBKDF2) and CKeyManager.deriveAuthAndEncryptionKeys() include the resolved iterations count in their return objects alongside salt without breaking existing callers
- [x] IBlindIndexKeyring entries (and/or passphrase-backed blind index keys) support an explicit per-key kdfIterations option so 310,000-derived legacy keys can coexist in search-only status alongside 600,000 active keys during zero-downtime migration
- [x] deriveBlindIndexHmacKey, CSearchIndex, and rewriteEncryptedFilters honor per-entry kdfIterations while enforcing [MIN_PBKDF2_ITERATIONS, maxAllowedIterations] without silent clamping
- [x] Unit and integration tests verify returned iterations metadata on deriveKey/deriveAuthAndEncryptionKeys and multi-era blind-index search/migration from 310,000-iteration passphrase keys to 600,000-iteration keys
- [x] Showcase docs, MCP manifests (npm --workspace=@katlux/mcp-helper run build:manifests), and .agents/skills/katlux-providers/providers/encryption-key-management.md + encryption-searchable.md document persisting iterations alongside salt and migrating legacy 310k passphrase blind indexes; npm run ai:test and npm run ai:check pass
