# [TASK-277-03] Fix remaining divergences in encryption skill docs

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `.agents/skills/katlux-providers/providers/`
- **Type**: `Documentation`
- **Parent Task**: `TASK-277`
- **Assignee**: Unassigned
- **Created At**: 2026-12-19T15:56:18.617Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T02:33:57.128Z

---

## 1. Objective

Five divergences remain inside `.agents/skills/katlux-providers/providers/`:
- `encryption-asymmetric.md` (L78-L98): passes `info: 'tenant-sharing-v1'` as a constructor/factory option to `CECDHEncryptionProvider`, whereas `AEncryptionProvider` and `CECDHEncryptionProvider` only read per-call `options?.info`.
- `encryption-key-management.md` (L167-L178): `reencryptDataset` example passes `blindIndex: { fields: ['email'], keyring: blindKeyring }` without `blindIndex.version` or `tokenVersion`, which throws `ERR_REINDEX_TOKEN_VERSION_REQUIRED`.
- `encryption.md` (L17): says "6 strict verification rules", while the pinning spec lists 7 rules.
- `encryption.md` (L18): says "v2 header framing protocol", while `CWebCryptoStreamCipher` and the streaming spec use v3 (`KTLXSTRM\x03`).
- `encryption-field-level.md` (L47-L61): `CFlatClientDataProvider` example sets `hmacKey`, `fields`, and `searchIndex: true` without `blindIndexFields` or `trigramFields`, so `_initSearchIndex()` leaves `_searchIndex` undefined.

---

## 2. Scope & Requirements

- Update `encryption.md` (verification rule count 6 -> 7, stream header v2 -> v3).
- Update `encryption-asymmetric.md` (per-call `info` option).
- Update `encryption-key-management.md` (add `tokenVersion` / `blindIndex.version` to `reencryptDataset` example).
- Update `encryption-field-level.md` (add explicit `blindIndexFields` / `trigramFields` to `CFlatClientDataProvider` example).

---

## 3. Notes

Updated the four encryption skill markdown docs under .agents/skills/katlux-providers/providers/ to match current source contracts (CECDHEncryptionProvider.ts per-call options?.info, validateReindexTokenVersioning in reencryptField.ts, CWebCryptoStreamCipher.ts v3 header framing, encryption-key-pinning.md 7 verification rules, and AEncryptedClientProvider._initSearchIndex explicit blindIndexFields/trigramFields). Verified via git diff; no internal task IDs added. Explicit waiver for npm run ai:check and npm run ai:test as this task only modified .agents/skills/ markdown files (no source, config, showcase, or test files changed).

---

## 4. Acceptance Criteria

- [x] encryption-asymmetric.md notes that info is a per-call option on CECDHEncryptionProvider encrypt/decrypt rather than a constructor/factory option
- [x] encryption-key-management.md reencryptDataset example includes tokenVersion / blindIndex.version so validateReindexTokenVersioning does not throw ERR_REINDEX_TOKEN_VERSION_REQUIRED
- [x] encryption.md says 7 strict verification rules and v3 header framing protocol to match the pinning and streaming specs
- [x] encryption-field-level.md CFlatClientDataProvider example declares explicit blindIndexFields / trigramFields alongside hmacKey and searchIndex: true
- [x] No internal todo/task IDs added to public skill docs
