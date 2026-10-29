# [BUG-037] Optimistic Mutations Break Encrypted Cache Invariants & Blind Index Search

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Major / Security & Correctness)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CAPIFlatClientDataProvider.ts`, `CAPITreeClientDataProvider.ts`
- **Related Files**: `packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider.ts:540-542, 574-581`, `packages/katlux-providers/services/DataProvider/CAPITreeClientDataProvider.ts:236-239`
- **Assignee**: Unassigned

---

## Description

Optimistic mutations (`create`, `update`, `delete`) in client API providers break both encryption invariants and blind-index search:

1. **Cache-at-Rest Invariant Broken on `create`**:
   - When calling `provider.create(newItem)`, `result.item` arrives in decrypted plaintext (or unencrypted form).
   - In `CAPIFlatClientDataProvider.ts:540-542`, `create()` pushes this decrypted plaintext item directly into `this._allData`.
   - `_allData` is supposed to strictly hold encrypted envelopes at rest. Storing plaintext in `_allData` causes subsequent operations to fail in strict mode with unencrypted plaintext violations.

2. **Blind Index Broken on Mutations**:
   - When an item is created or updated, `provider.update(id, patch)` re-encrypts the field but **does not invoke `searchIndex.indexRow()`**.
   - The newly created or updated record never gets indexed into the client-side blind index or trigram index.
   - Searching for the newly created item returns 0 results until a full hard refresh re-fetches the entire dataset from the server.

---

## Acceptance Criteria

1. **Encrypted Ingestion on Mutation**:
   - `provider.create()` and `provider.update()` must ensure that any row stored into `_allData` adheres to the configured encryption format (re-encrypting fields if plaintext).
2. **Synchronize Search Index**:
   - Automatically invoke `searchIndex.indexRow(row)` upon successful `create` or `update` so newly created/modified records immediately match blind index equality and trigram queries.
3. **Automated Unit Tests**:
   - Add tests in `CAPIFlatClientDataProvider.spec.ts` asserting that (1) creating an item preserves encrypted `_allData` invariants, and (2) immediately filtering for the newly created item finds the record.
