# [BUG-019] Remove In-House SQL Generator from `rewriteEncryptedFilters` & Preserve Native `IDataFilter` Tree (No ORM)

- **Status**: `[x] DONE`
- **Priority**: `P0 (Critical / Architecture & Security)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `rewriteEncryptedFilters.ts`, `types/search.ts`
- **Related Files**: `packages/katlux-providers/services/EncryptionProvider/rewriteEncryptedFilters.ts:39-53, 104-198`, `packages/katlux-providers/services/EncryptionProvider/types/search.ts:30-80`
- **Related Task**: `[TASK-032]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-032-server-provider-encrypted-query-middleware.md)
- **Assignee**: Unassigned

---

## Architectural Context ("No ORM" Standard)

Katlux is strictly a **UI component library and headless data provider layer** (`@katlux/toolkit`, `@katlux/providers`). It is **not** an ORM, SQL builder, or persistence backend.

During `TASK-039`, an in-house SQL string compiler (`formatClausesToSql`) was improperly added to `rewriteEncryptedFilters.ts`. It attempted to render dialect-specific SQL strings for PostgreSQL (`= ANY`), MySQL, and SQLite (`IN (?, ?)`).

Because Katlux is not an ORM, this hand-rolled SQL builder introduced critical defects:
1. It flattened compound filter trees (`or`, `nor`, `nand`) into a single 1D array joined by `AND` (`rewriteEncryptedFilters.ts:195`), turning `{ or: [{ email: 'a' }, { email: 'b' }] }` into impossible `AND` conditions and inverting `NOR` exclusions.
2. It implemented brittle parameter numbering (`$1`, `?`) and chunking logic that belongs in a database driver or ORM, not a UI toolkit.
3. It remained completely orphaned: **no DataProvider in Katlux actually calls or uses the generated SQL strings**.

---

## Proposed Solution

**Rip out the SQL string generator completely.**

`rewriteEncryptedFilters` must operate strictly as an **`IDataFilter` AST transformation function**:
- **Input**: Standard Katlux `IDataFilter | IDataFilter[]` (supports compound `and`, `or`, `nor`, `nand`).
- **Output**: Transformed `IDataFilter | IDataFilter[]` where blind-indexed field targets are rewritten to their index columns (e.g. `field: 'email_bidx'`) and values are expanded to multi-KID candidate token arrays (`operator: 'in'`, `value: [tActive, tSearchOnly]`).
- **Compound Tree**: Preserves the exact `and`/`or` hierarchy in the output `IDataFilter` tree.
- **Execution**: The developer / server endpoint feeds the resulting `IDataFilter` into whatever database backend or ORM they choose (Prisma, Drizzle, Kysely, TypeORM, Knex, Supabase, or MongoDB).

---

## Acceptance Criteria

1. **Delete SQL Formatter & Dialect Types**:
   - Remove `formatClausesToSql()` from `rewriteEncryptedFilters.ts`.
   - Remove `IRenderedSqlClause`, `TPersistenceDialect`, `format()`, and dialect parameter chunking from `types/search.ts` and `rewriteEncryptedFilters.ts`.
2. **Pure `IDataFilter` Transformation**:
   - `rewriteEncryptedFilters(filters, options)` returns:
     ```ts
     Promise<{
       filters: IDataFilter | IDataFilter[]
       totalCandidateTokens: number
     }>
     ```
   - Retain full recursive tree structure: `{ or: [A, B] }` transforms into `{ or: [A_rewritten, B_rewritten] }`.
3. **Multi-KID Token Expansion**:
   - Equality (`==`, `in`) on blind-indexed fields expands to `{ field: '<field>_bidx', operator: 'in', value: tokenCandidates }`.
   - Negative equality (`!=`, `nin`, `not in`) expands to `{ field: '<field>_bidx', operator: 'nin', value: tokenCandidates }`.
   - Unencrypted fields pass through unchanged in their respective tree positions.
4. **Automated Unit Tests**:
   - Update `multi-kid-blind-index.spec.ts` to test `rewriteEncryptedFilters` output as `IDataFilter` structures.
   - Verify `OR`, `AND + OR`, and nested tree structures retain their logical grouping.
