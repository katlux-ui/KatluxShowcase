# [TASK-039] @katlux/providers: Multi-KID Blind Index Search & Query Resolution

- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CKeyManager`, `rewriteEncryptedFilters`
- **Depends On**: `[TASK-032]` (introduces `rewriteEncryptedFilters` and the abstract persistence clause format)
- **Related RFC**: `[RFC-001]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/RFC-001-encrypted-search-and-filtering.md)
- **Assignee**: AI Agent
- **Completed**: 2026-10-21

---

## Description

Keep blind-index search working across HMAC key rotation.

After a blind-index HMAC key is rotated, rows indexed under older keys keep their old tokens until they are re-indexed. If search tokens are computed only with the active key, those rows silently stop matching.

This task adds:
1. A blind-index keyring with an explicit lifecycle state per key.
2. `CKeyManager.computeMultiBlindIndex`: candidate tokens for the active key and every `search-only` key.
3. Multi-token expansion inside `rewriteEncryptedFilters` (TASK-032), emitted as abstract `in` clauses that TASK-032's dialect formatter renders (`= ANY($1)` for PostgreSQL, `IN (?, …)` for MySQL / SQLite).

Writes always use the active key only. The search set shrinks back to one token once old keys are retired.

---

## Acceptance Criteria

### 1. Blind-Index Keyring
- [x] Define:
  ```ts
  export type TBlindIndexKeyStatus = 'active' | 'search-only' | 'retired'

  export interface IBlindIndexKeyring {
    activeKid: string
    keys: Record<string, { key: CryptoKey; status: TBlindIndexKeyStatus }>
  }
  ```
  - Exactly one key may be `active`, and it must equal `activeKid` (validated; else `ERR_BIDX_KEYRING_INVALID`).
  - `retired` keys are never used for writes or searches.
- [x] Keep this separate from the encryption keyring (domain separation, as required by TASK-032).

### 2. Token Generation (`CKeyManager.computeMultiBlindIndex`)
- [x] `computeMultiBlindIndex(value, keyring): Promise<string[]>`:
  - Delegates to the existing `computeBlindIndex` for every `active` and `search-only` key, so normalization (NFKC → trim → lowercase) is identical to write-time tokens.
  - Returns de-duplicated tokens with the active key's token first.
  - Empty / null input returns `[]`. No candidates means "no match", not "match everything".
- [x] `computeWriteBlindIndex(value, keyring): Promise<string>`: active key only, used by ingest paths.

### 3. `rewriteEncryptedFilters` Integration (on top of TASK-032)
- [x] For `==` and `in` on blind-indexed fields, expand each value to its candidate tokens and emit one abstract clause: `{ column: '<field>_bidx', op: 'in', values: string[] }`.
- [x] For `!=` / `not in`, emit `{ op: 'notIn' }` over all candidate tokens. A row is excluded if it matches any key generation.
- [x] Guard rails:
  - `maxCandidateTokens` option (default `500`). Exceeding it throws `ERR_BIDX_TOO_MANY_CANDIDATES`, never silently truncates.
  - Formatter chunks bound parameters to respect driver limits (e.g. SQLite `SQLITE_MAX_VARIABLE_NUMBER`), or uses a single array parameter where the dialect supports it (PostgreSQL `= ANY($1::text[])`).
- [x] Works identically in client data providers and server middleware (no server session state).

### 4. Documentation
- [x] Rotation runbook in the providers encryption skill:
  1. Add the new key as `active` and demote the old one to `search-only`.
  2. Re-index rows in the background (app-owned job: decrypt → `computeWriteBlindIndex` → write with an optimistic-lock check on `updatedAt`/version).
  3. Mark the old key `retired` once no rows reference it.
- [x] Note the leakage trade-off: while several keys are searchable, an observer of query results can tell which key generation a matching row was indexed under. Keep the `search-only` window short.
- [x] Update RFC-001 status.

---

## Verification

- [x] Generation: a keyring with 1 `active` + 2 `search-only` + 1 `retired` key returns exactly 3 distinct tokens, active first.
- [x] Normalization parity: `computeMultiBlindIndex(v)[0] === computeBlindIndex(v, activeKey)` for mixed-case, padded, and Unicode-composed inputs.
- [x] Search continuity: a row indexed under `v1` is found while `v2` is active and `v1` is `search-only`, and is no longer found after `v1` is `retired`.
- [x] Negation: `!=` excludes rows indexed under any non-retired key generation.
- [x] Guard rail: an `in` filter with values × keys > `maxCandidateTokens` throws `ERR_BIDX_TOO_MANY_CANDIDATES`.
- [x] Formatting: abstract clauses render correctly for PostgreSQL (`= ANY`), MySQL and SQLite (`IN (?, …)`, chunked when over the parameter limit).
- [x] Keyring validation: zero or multiple `active` keys, or `activeKid` mismatch, throws `ERR_BIDX_KEYRING_INVALID`.
