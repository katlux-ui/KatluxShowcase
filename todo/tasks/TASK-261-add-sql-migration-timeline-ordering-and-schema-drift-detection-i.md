# [TASK-261] Add SQL migration timeline ordering and schema drift detection in @katlux/mcp-core

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/src/introspection/analyzers/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:39:03.959Z

---

## 1. Objective

Currently packages/katlux-mcp-core/src/introspection/analyzers/sql.ts and ormAnalyzer.ts extract individual CREATE TABLE, ALTER TABLE, and ORM model blocks without ordering migrations into an effective chronological schema timeline, parsing JS/TS migration runners (Knex, Drizzle, TypeORM, Supabase), indexing indexes/enums/triggers/RLS policies, or flagging schema drift between ORM models and SQL migrations.

---

## 2. Scope & Requirements

- Add chronological migration ordering, effective table schema computation, and index/enum/trigger/RLS extraction in packages/katlux-mcp-core/src/introspection/analyzers/sql.ts
- Support JS/TS migration runners and ORM-vs-migration schema drift warnings in packages/katlux-mcp-core/src/introspection/analyzers/ormAnalyzer.ts

---

## 3. Acceptance Criteria

- [ ] SQL migration files are ordered deterministically by numeric/timestamp prefix to compute effective post-migration table schemas while recording per-migration up/down lineage.
- [ ] JS/TS migration files (Drizzle, Knex, Supabase, TypeORM up/down migration runners) are indexed alongside raw .sql migration files.
- [ ] SQL DDL extraction in packages/katlux-mcp-core/src/introspection/analyzers/sql.ts captures CREATE INDEX, enums (CREATE TYPE), triggers, and RLS policies.
- [ ] katlux_inspect_project scope="sql" surfaces migration order, effective columns, and drift warnings when ORM model schemas diverge from SQL migrations, verified by unit tests.
