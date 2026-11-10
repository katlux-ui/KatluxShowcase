# [BUG-048] `rewriteEncryptedFilters`: Shorthand Compound Filter Bypass (`{ or: [...] }`) & Compound Key-Value Leaf Operator Bug

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Urgent / Security & Correctness)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`services/EncryptionProvider/rewriteEncryptedFilters.ts`, `services/EncryptionProvider/CSearchIndex.spec.ts`)
- **Related Files**:
  - `packages/katlux-providers/services/EncryptionProvider/rewriteEncryptedFilters.ts`
  - `packages/katlux-providers/services/EncryptionProvider/multi-kid-blind-index.spec.ts`
  - `packages/katlux-providers/services/EncryptionProvider/CSearchIndex.spec.ts`
- **Assignee**: Unassigned

---

## 1. Problem Statement & Root Cause

While `[BUG-019]` replaced the flat `unpackFilters` SQL string joiner with a recursive AST rewriter (`rewriteFilterNode`) in `rewriteEncryptedFilters.ts`, three gaps remain when compared against the security audit report:

1. **Shorthand Compound & Leaf Filter Bypass (`{ or: [{ email: 'a' }, { email: 'b' }] }`)**:
   - Katlux's filter normalization (`normalizeFilter` in `filterLogic.ts` and `CSearchIndex.ts`) accepts shorthand filter syntax such as `{ or: [{ email: 'a' }, { email: 'b' }] }`, `{ and: [...] }`, `{ nor: [...] }`, `{ nand: [...] }`, and shorthand leaf objects `{ email: 'a' }` that omit top-level `operator` and `field` keys.
   - In `rewriteEncryptedFilters.ts` (`L354-L470`), `rewriteFilterNode` only checks `item.operator` and `item.field`. When passed `{ or: [{ email: 'a' }, { email: 'b' }] }`, `item.operator` is `undefined` and `item.field` is `undefined`, so `rewriteFilterNode` falls through to `L469` (`return item`) and returns the shorthand filter **completely unrewritten**, leaking plaintext search terms (`'a'`, `'b'`) downstream.

2. **Key-Value Criteria Under Compound Operator (`{ operator: 'or', field: { email: 'a', name: 'b' } }`)**:
   - In `rewriteEncryptedFilters.ts` (`L394-L403`), when `item.operator` is a compound operator (`'and'`, `'or'`, `'nand'`, `'nor'`) and `item.field` is a key-value map of field values (`{ email: 'a', department: 'Finance' }`), `L397` invokes:
     ```ts
     const rewrittenLeaf = await rewriteLeaf(key, op, val, item.active, false)
     ```
   - Because `op` is the compound operator (e.g. `'or'`), `rewriteLeaf` checks `op` against range, substring, equality, and negation operators, fails to match any of them, and throws `ERR_BIDX_UNSUPPORTED_OPERATOR: Operator 'or' is not supported on blind index field 'email'` instead of rewriting each leaf with `EDataFilterOperator.Equal` (`'=='`) under the parent compound operator.

3. **Test Title vs. Assertion Mismatch in `CSearchIndex.spec.ts`**:
   - In `packages/katlux-providers/services/EncryptionProvider/CSearchIndex.spec.ts` (`L68-L92`), the test titled `'compiles synchronous filter evaluators for compound AND / OR queries'` still only tests `EDataFilterOperator.And` and does not include an `Or` evaluator check.

---

## 2. Proposed Solution

1. **Normalize / Handle Shorthand Compound & Leaf Nodes in `rewriteFilterNode`**:
   - Detect top-level shorthand compound keys (`and`, `or`, `nand`, `nor`) on `item` when `item.operator === undefined` and `item.field === undefined`, and recursively rewrite their child filter arrays/maps into canonical compound `IDataFilter` nodes (or preserve the shorthand structure with rewritten children).
   - Detect shorthand leaf objects (e.g., `{ email: 'a' }` inside `{ or: [{ email: 'a' }, { email: 'b' }] }`) and rewrite managed encrypted fields via `rewriteLeaf(key, EDataFilterOperator.Equal, val, item.active, false)`.
2. **Fix Compound Key-Value Leaf Operator (`L397`)**:
   - In `rewriteEncryptedFilters.ts:397`, pass `EDataFilterOperator.Equal` instead of the parent compound operator `op` when expanding key-value pairs under a compound filter:
     ```ts
     const rewrittenLeaf = await rewriteLeaf(key, EDataFilterOperator.Equal, val, item.active, false)
     ```
3. **Update `CSearchIndex.spec.ts:68-92`**:
   - Add an explicit `EDataFilterOperator.Or` compound filter evaluation assertion inside `'compiles synchronous filter evaluators for compound AND / OR queries'`.

---

## 3. Acceptance Criteria

- [x] Passing `{ or: [{ email: 'alice@example.com' }, { email: 'bob@example.com' }] }` (as well as `and`, `nor`, `nand` shorthand variants) to `rewriteEncryptedFilters` rewrites all blind-indexed/trigram/bucketed leaf fields into tokenized predicates and never leaves plaintext values in the returned AST.
- [x] Passing `{ operator: EDataFilterOperator.Or, field: { email: 'alice@example.com', department: 'Engineering' }, active: true }` rewrites `email` using `EDataFilterOperator.Equal` -> `EDataFilterOperator.In` over candidate blind-index tokens while preserving the outer `Or` operator.
- [x] `CSearchIndex.spec.ts:68-92` tests both `EDataFilterOperator.And` and `EDataFilterOperator.Or`.
- [x] Unit tests in `multi-kid-blind-index.spec.ts` cover shorthand `{ or: [...] }`, `{ nor: [...] }`, `{ nand: [...] }`, and key-value compound `field` maps.

