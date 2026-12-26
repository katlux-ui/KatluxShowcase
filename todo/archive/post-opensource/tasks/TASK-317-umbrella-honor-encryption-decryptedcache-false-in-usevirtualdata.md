# [TASK-317] Umbrella: Honor encryption.decryptedCache: false in useVirtualDataset off-screen and page-switch row caches

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/**`)
- **Type**: `Security Hardening`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T22:43:59.524Z
- **Updated**: 2026-12-26
- **Closed At**: 2026-12-26T01:24:52.772Z

---

## 1. Objective

`AEncryptedClientProvider` defaults `decryptedCache` to `false` so decrypted rows from previous pages are released for garbage collection upon page transitions on zero-trust terminals. However, listing components (`KDatatable`, `KDataIterator`, `KTree`) consume providers through `useVirtualDataset`, which maintains its own `deliveredRowsCache` and `deliveredIndexCache`. Currently, `useVirtualDataset` accumulates decrypted rows with `reset = false` across both virtual-scroll page fetches and pagination `pageSwitch` transitions without checking `provider.encryption?.decryptedCache` or enforcing an LRU bound, keeping every visited row decrypted in component memory until filter/sort changes or unmount.

---

## 2. Scope & Requirements

- Umbrella task coordinating `encryption.decryptedCache` enforcement in `useVirtualDataset` (`@katlux/toolkit`) and synchronized documentation updates across showcase pages, MCP manifests, and skill files.

---

## 3. Notes

Closed umbrella task after completion of all subtasks:
- TASK-317-01 ([x] CLOSED, commit 1974a7ed): Enforced `encryption.decryptedCache` eviction and `maxDecryptedCacheSize` LRU bounds in `useVirtualDataset` with unit test coverage (`npm run ai:test` and `npm run ai:check` verified during subtask closeout).
- TASK-317-02 ([x] CLOSED, commit 8ac44365): Documented `useVirtualDataset` encrypted row eviction lifecycle across showcase docs, rebuilt MCP helper manifests, and updated provider skills (`npm run ai:check` verified during subtask closeout).

---

## 4. Subtasks

- [x] **TASK-317-01**: Enforce encryption.decryptedCache eviction and LRU bounds in useVirtualDataset (`[x] CLOSED`)
- [x] **TASK-317-02**: Document useVirtualDataset encrypted row eviction lifecycle across showcase docs, skills, and MCP manifests (`[x] CLOSED`)

---

## 5. Acceptance Criteria

- [x] When provider encryption is enabled and `decryptedCache` is false/unset, `useVirtualDataset` evicts off-screen and previous-page decrypted row payloads across page switches and virtual scroll window shifts with unit test coverage
- [x] When `decryptedCache: true` is configured, `useVirtualDataset` enforces bounded row retention aligned with `maxDecryptedCacheSize` without breaking multi-page selection state
- [x] Showcase documentation pages, MCP helper manifests (rebuilt), and skill files accurately document component-level decrypted row retention and eviction behavior
