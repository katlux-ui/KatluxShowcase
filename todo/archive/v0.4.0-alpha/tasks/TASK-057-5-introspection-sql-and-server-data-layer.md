# [TASK-057-05] Phase 2: SQL DDL, Embedded SQL, NoSQL Collections & Route-to-Database Linking (`scope: 'sql'`)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium / Completes the Cross-Stack Chain)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp` (`src/introspection/analyzers/sql.ts`, `src/tools/inspectProject.ts`)
- **Parent Task**: `TASK-057`
- **Related Tasks**: TASK-057-3
- **Assignee**: Unassigned

---

## 1. Objective

_No objective provided._

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. Goal

Extend the slice chain to **UI → Provider → API → Database (SQL Tables & NoSQL Collections)**, so the AI uses real table, column, and collection/document field names instead of guessing them.

---

## 4. Deliverables

### 2.1 `.sql` schema extraction
- Lightweight tokenizer/regex (no full SQL parser dependency). Comments and string literals are stripped first via `identifiersOnly` (TASK-057-1).
- Supported: `CREATE TABLE`, `ALTER TABLE … ADD/DROP/RENAME COLUMN`, `CREATE VIEW`, `CREATE INDEX`; column names, types, `PRIMARY KEY`, `REFERENCES` (FK). Quoted identifiers (`"x"`, `` `x` ``, `[x]`) for PostgreSQL / MySQL / SQLite / SQL Server.
- **Simple `ALTER TABLE` listing (no complex migration replay engine)**: Report the `CREATE TABLE` definition (`file:line`) and list any `ALTER TABLE <name>` statements underneath it with their `file:line` and altered column identifiers (e.g., `+ altered in 004_add_tax_id.sql:L3 (ADD COLUMN tax_id VARCHAR)`).
- Seed / data files: summarized only as `N INSERT statements into <table>`. **No values, ever.**

### 2.2 Embedded SQL & NoSQL queries in server code
- **Embedded SQL**: Scan `server/**` and repository/service files for tagged templates (`` sql`…` ``), `db.query(…)`, `knex.raw(…)`, `pool.query(…)`, and string literals starting with `SELECT` / `INSERT` / `UPDATE` / `DELETE` / `WITH`. Extract table names (`FROM`, `JOIN`, `INTO`, `UPDATE`) and referenced columns (`file:line`, statement kind only).
- **Non-SQL (NoSQL) Databases**:
  - **MongoDB / Native Driver**: `db.collection('<name>')`, `.aggregate(...)`, `.find(...)`, `.insertOne(...)`, `.updateOne(...)`.
  - **Firestore / Supabase / Document DBs**: `.collection('<name>')`, `.from('<name>')`, DynamoDB `TableName: '<name>'`.
  - **Redis / Key-Value**: `redis.get/set/hget/hset('<prefix>:...')` static key prefixes.
- Interpolated or concatenated table/collection names → labelled `inferred` or `dynamic`.

### 2.3 Bidirectional Database (SQL / NoSQL) ↔ Route ↔ Provider ↔ Component ↔ Page Linking
- A server route handler that queries SQL tables or NoSQL collections (directly, or via a 1-hop import of a repository/service/model class) gets a bidirectional **API ↔ Service/Class ↔ DB** edge.
- Combined with the Phase 1 edges (`Page ↔ Component ↔ Provider ↔ API`), querying **any Database Table, View, or NoSQL Collection** automatically resolves the full upward chain to the **Pages and Components** that display or mutate that database object (and vice-versa: querying a Page shows all underlying DB tables/collections it touches).
- Flag handlers that read Katlux `IDataFilter` / pagination parameters (imports from `@katlux/providers` server utilities), because those are where filter/sort features are implemented.

### 2.4 Tool surface
- New scope `scope: 'sql'` (returns SQL tables, ORM models from TASK-057-6, and NoSQL collections/schemas; optionally filtered with `target`).
- `scope: 'slice'` now includes the Database (SQL / NoSQL) layer.

---

## 5. Security Rules (Non-Negotiable)

- Output contains **identifiers only**: table, collection, column, field, index, view names and types. Never string literals, numeric values from `VALUES`, document seed payloads, comments, or full query strings.
- Denylisted dump files (`*dump*.sql`, `*.dump`, `*.bak`, `*.sqlite`, `*.db`) are never read (TASK-057-1).

---

## 6. Non-Goals

- Full SQL execution-plan analysis or connecting to a live database.

---

## 7. Acceptance Criteria

- [x] Fixture tests with PostgreSQL, MySQL and SQLite DDL samples (`CREATE TABLE` + `ALTER TABLE` annotations).
- [x] Fixture tests with NoSQL operations (`db.collection('...')`, Firestore `.collection('...')`, Redis key prefixes).
- [x] Seed file containing a fake secret: the secret string never appears in any output (asserted).
- [x] Embedded SQL and NoSQL detection with correct `file:line` and table/collection names.
- [x] Route → DB edges appear in `slice` output for scenarios S2 and S3.
- [x] `npm run ai:check` 0 errors; `npm run ai:test` passes.
