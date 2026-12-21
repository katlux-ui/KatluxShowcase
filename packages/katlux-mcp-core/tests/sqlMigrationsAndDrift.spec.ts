import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {
	handleInspectProject,
	clearWorkspaceIndexCache,
	analyzeSqlFile,
	analyzeOrmAndDatabase,
	parseMigrationPrefix,
	compareMigrationInfos,
	setTestServerRoot
} from '../src/index.js'

describe('SQL Migration Timeline Ordering, DDL Extraction, JS/TS Runners, and Schema Drift', () => {
	let fixtureDir: string

	beforeEach(() => {
		clearWorkspaceIndexCache()
		fixtureDir = mkdtempSync(join(tmpdir(), 'katlux-sql-timeline-'))
		setTestServerRoot(fixtureDir)
		writeFileSync(
			join(fixtureDir, 'package.json'),
			JSON.stringify({ name: 'sql-timeline-app', dependencies: {} })
		)
	})

	afterEach(() => {
		clearWorkspaceIndexCache()
		try {
			rmSync(fixtureDir, { recursive: true, force: true })
		} catch {
			// ignore cleanup error
		}
	})

	describe('1. Migration Prefix Parsing and Chronological Ordering', () => {
		it('orders numeric, Flyway versioned, and timestamp prefixes deterministically', () => {
			const paths = [
				'migrations/10_add_bio.sql',
				'migrations/2_add_role.sql',
				'migrations/20240201090000_create_invoices.sql',
				'migrations/2024-01-15_create_orgs.sql',
				'migrations/1_init.sql'
			]
			const sorted = paths
				.map(p => ({ path: p, info: parseMigrationPrefix(p) }))
				.sort((a, b) => compareMigrationInfos(a.info, b.info))
				.map(x => x.path)

			expect(sorted).toEqual([
				'migrations/1_init.sql',
				'migrations/2_add_role.sql',
				'migrations/10_add_bio.sql',
				'migrations/2024-01-15_create_orgs.sql',
				'migrations/20240201090000_create_invoices.sql'
			])
		})

		it('orders Flyway multi-segment versions numerically (V1.2 before V1.10)', () => {
			const a = parseMigrationPrefix('db/migrations/V1.10__later.sql')
			const b = parseMigrationPrefix('db/migrations/V1.2__earlier.sql')
			expect(compareMigrationInfos(b, a)).toBeLessThan(0)
		})

		it('splits inline up/down SQL markers and ignores down DDL in forward tables', () => {
			const sql = `
-- +goose Up
CREATE TABLE accounts (
	id SERIAL PRIMARY KEY,
	name VARCHAR(120) NOT NULL
);

-- +goose Down
DROP TABLE accounts;
`
			const res = analyzeSqlFile('migrations/001_accounts.sql', sql)
			expect(res.tables).toHaveLength(1)
			expect(res.tables[0].name).toBe('accounts')
			expect(res.migration?.direction).toBe('both')
			expect(res.migration?.up?.operations).toContain('CREATE TABLE accounts')
			expect(res.migration?.down?.operations).toContain('DROP TABLE accounts')
			expect(res.migration?.tablesDropped).toEqual([])
		})
	})

	describe('2. SQL DDL Extras: CREATE INDEX, CREATE TYPE ENUM, Triggers, and RLS Policies', () => {
		it('extracts indexes, PostgreSQL enums (including DO $$ blocks), triggers, and RLS policies', () => {
			const sql = `
DO $$ BEGIN
	CREATE TYPE user_role AS ENUM ('admin', 'member', 'guest');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'owner';

CREATE TABLE users (
	id UUID PRIMARY KEY,
	email TEXT NOT NULL,
	role user_role NOT NULL
);

CREATE UNIQUE INDEX CONCURRENTLY idx_users_email ON public.users USING btree (lower(email)) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_users_updated
	BEFORE INSERT OR UPDATE ON users
	FOR EACH ROW
	EXECUTE FUNCTION set_updated_at();

ALTER TABLE users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_select_own" ON users
	AS PERMISSIVE
	FOR SELECT
	TO authenticated
	USING (auth.uid() = id);
`
			const res = analyzeSqlFile('supabase/migrations/20240101000000_init.sql', sql)

			expect(res.enums).toHaveLength(1)
			expect(res.enums[0].name).toBe('user_role')
			expect(res.enums[0].values).toEqual(['admin', 'member', 'guest'])

			expect(res.indexes).toHaveLength(1)
			expect(res.indexes[0].name).toBe('idx_users_email')
			expect(res.indexes[0].tableName).toBe('users')
			expect(res.indexes[0].columns).toEqual(['email'])
			expect(res.indexes[0].unique).toBe(true)
			expect(res.indexes[0].method).toBe('btree')
			expect(res.indexes[0].isPartial).toBe(true)

			expect(res.triggers).toHaveLength(1)
			expect(res.triggers[0].name).toBe('trg_users_updated')
			expect(res.triggers[0].tableName).toBe('users')
			expect(res.triggers[0].timing).toBe('BEFORE')
			expect(res.triggers[0].events).toEqual(['INSERT', 'UPDATE'])
			expect(res.triggers[0].functionName).toBe('set_updated_at')

			expect(res.policies).toHaveLength(1)
			expect(res.policies[0].name).toBe('users_select_own')
			expect(res.policies[0].tableName).toBe('users')
			expect(res.policies[0].command).toBe('SELECT')
			expect(res.policies[0].roles).toEqual(['authenticated'])
			expect(res.policies[0].permissive).toBe(true)

			expect(res.alterations.some(a => a.kind === 'enable-rls' && a.tableName === 'users')).toBe(true)
			expect(res.alterations.some(a => a.kind === 'alter-enum' && a.columnName === 'owner')).toBe(true)
		})
	})

	describe('3. JS/TS Migration Runners (Knex, TypeORM, Drizzle, Supabase)', () => {
		it('parses Knex up/down migrations with createTable, alterTable, and indexes', () => {
			const knexCode = `
import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
	await knex.schema.createTable('projects', (table) => {
		table.increments('id')
		table.string('slug', 100).notNullable().unique()
		table.boolean('archived').notNullable()
		table.index(['slug'], 'idx_projects_slug')
	})
}

export async function down(knex: Knex): Promise<void> {
	await knex.schema.dropTable('projects')
}
`
			const res = analyzeOrmAndDatabase('migrations/001_projects.ts', knexCode)
			expect(res.migration?.runner).toBe('knex')
			expect(res.migration?.direction).toBe('both')
			expect(res.tables).toHaveLength(1)
			expect(res.tables[0].name).toBe('projects')
			expect(res.tables[0].columns.map(c => c.name)).toEqual(['id', 'slug', 'archived'])
			expect(res.indexes).toHaveLength(1)
			expect(res.indexes[0].name).toBe('idx_projects_slug')
			expect(res.migration?.down?.operations).toContain('DROP TABLE projects')
		})

		it('parses TypeORM MigrationInterface up/down runners', () => {
			const typeormCode = `
import { MigrationInterface, QueryRunner, Table, TableColumn } from 'typeorm'

export class AddBilling1705320000000 implements MigrationInterface {
	public async up(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.createTable(new Table({
			name: 'invoices',
			columns: [
				{ name: 'id', type: 'int', isPrimary: true },
				{ name: 'amount', type: 'decimal', isNullable: false }
			]
		}))
		await queryRunner.addColumn('users', new TableColumn({ name: 'billing_id', type: 'varchar', isNullable: true }))
	}

	public async down(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.dropColumn('users', 'billing_id')
		await queryRunner.dropTable('invoices')
	}
}
`
			const res = analyzeOrmAndDatabase('migrations/1705320000000-AddBilling.ts', typeormCode)
			expect(res.migration?.runner).toBe('typeorm')
			expect(res.tables).toHaveLength(1)
			expect(res.tables[0].name).toBe('invoices')
			expect(res.alterations.some(a => a.direction === 'up' && a.kind === 'add-column' && a.columnName === 'billing_id')).toBe(true)
			expect(res.migration?.down?.operations).toContain('ALTER TABLE users DROP COLUMN billing_id')
			expect(res.migration?.down?.operations).toContain('DROP TABLE invoices')
		})

		it('parses Drizzle and Supabase JS/TS migration runners', () => {
			const drizzleMig = `
import { sql } from 'drizzle-orm'

export async function up(db: any) {
	await db.execute(sql\`ALTER TABLE invoices ADD COLUMN currency VARCHAR(3) NOT NULL;\`)
}

export async function down(db: any) {
	await db.execute(sql\`ALTER TABLE invoices DROP COLUMN currency;\`)
}
`
			const dRes = analyzeOrmAndDatabase('drizzle/0002_add_currency.ts', drizzleMig)
			expect(dRes.migration?.runner).toBe('drizzle')
			expect(dRes.alterations.some(a => a.direction === 'up' && a.tableName === 'invoices' && a.columnName === 'currency')).toBe(true)

			const supaMig = `
export async function up(supabase: any) {
	await supabase.rpc('exec_sql', { query: '' })
	await sql\`
		ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
		CREATE POLICY "invoices_owner" ON invoices FOR SELECT TO authenticated USING (true);
	\`
}
`
			const sRes = analyzeOrmAndDatabase('supabase/migrations/20240501120000_rls.ts', supaMig)
			expect(sRes.migration?.runner).toBe('supabase')
			expect(sRes.policies).toHaveLength(1)
			expect(sRes.policies[0].name).toBe('invoices_owner')
		})
	})

	describe('4. End-to-End Timeline Replay & ORM Schema Drift Detection via scope="sql"', () => {
		it('computes effective post-migration columns, pairs up/down files, and reports zero drift when ORM matches', async () => {
			mkdirSync(join(fixtureDir, 'migrations'), { recursive: true })
			mkdirSync(join(fixtureDir, 'db'), { recursive: true })

			writeFileSync(
				join(fixtureDir, 'migrations/001_users.up.sql'),
				`CREATE TYPE role_type AS ENUM ('admin', 'member');
CREATE TABLE users (
	id SERIAL PRIMARY KEY,
	email VARCHAR(255) NOT NULL UNIQUE,
	legacy_flag BOOLEAN,
	role role_type NOT NULL
);`
			)
			writeFileSync(
				join(fixtureDir, 'migrations/001_users.down.sql'),
				`DROP TABLE users;\nDROP TYPE role_type;`
			)
			writeFileSync(
				join(fixtureDir, 'migrations/002_cleanup_users.sql'),
				`ALTER TABLE users DROP COLUMN legacy_flag, ADD COLUMN display_name TEXT;`
			)
			writeFileSync(
				join(fixtureDir, 'migrations/003_rename_display.ts'),
				`import type { Knex } from 'knex'
export async function up(knex: Knex) {
	await knex.schema.alterTable('users', (table) => {
		table.renameColumn('display_name', 'full_name')
	})
}
export async function down(knex: Knex) {
	await knex.schema.alterTable('users', (table) => {
		table.renameColumn('full_name', 'display_name')
	})
}`
			)
			// Matching Drizzle ORM schema
			writeFileSync(
				join(fixtureDir, 'db/schema.ts'),
				`import { pgTable, serial, varchar, text, pgEnum } from 'drizzle-orm/pg-core'
export const roleType = pgEnum('role_type', ['admin', 'member'])
export const users = pgTable('users', {
	id: serial('id').primaryKey(),
	email: varchar('email', { length: 255 }).notNull().unique(),
	role: roleType('role').notNull(),
	fullName: text('full_name')
})`
			)

			const res = await handleInspectProject({ scope: 'sql', format: 'json', cwd: fixtureDir })
			const json = JSON.parse(res.content[0].text)

			expect(json.migrations).toHaveLength(3)
			expect(json.migrations.map((m: any) => m.order)).toEqual([1, 2, 3])
			expect(json.migrations[0].up.filePath).toBe('migrations/001_users.up.sql')
			expect(json.migrations[0].down.filePath).toBe('migrations/001_users.down.sql')
			expect(json.migrations[2].runner).toBe('knex')

			const effectiveUsers = json.effectiveTables.find((t: any) => t.name === 'users')
			expect(effectiveUsers).toBeDefined()
			expect(effectiveUsers.columns.map((c: any) => c.name)).toEqual(['id', 'email', 'role', 'full_name'])
			expect(json.driftWarnings).toEqual([])
		})

		it('flags ORM-vs-migration schema drift warnings and clears them once a new migration reconciles', async () => {
			mkdirSync(join(fixtureDir, 'migrations'), { recursive: true })
			mkdirSync(join(fixtureDir, 'db'), { recursive: true })

			writeFileSync(
				join(fixtureDir, 'migrations/001_init.sql'),
				`CREATE TABLE users (
	id SERIAL PRIMARY KEY,
	email VARCHAR(255) NOT NULL,
	age INT NOT NULL
);
CREATE TABLE legacy_audit (
	id SERIAL PRIMARY KEY
);
CREATE TABLE _prisma_migrations (
	id VARCHAR(64) PRIMARY KEY
);`
			)
			writeFileSync(
				join(fixtureDir, 'migrations/002_drop_legacy.sql'),
				`DROP TABLE legacy_audit;`
			)
			// Divergent Drizzle ORM model: missing age, phone missing in SQL, email nullable mismatch, extra ORM table sessions
			writeFileSync(
				join(fixtureDir, 'db/schema.ts'),
				`import { pgTable, serial, varchar, text } from 'drizzle-orm/pg-core'
export const users = pgTable('users', {
	id: serial('id').primaryKey(),
	email: text('email'),
	phone: varchar('phone', { length: 32 }).notNull()
})
export const sessions = pgTable('sessions', {
	id: serial('id').primaryKey()
})`
			)

			const textRes = await handleInspectProject({ scope: 'sql', cwd: fixtureDir })
			const text = textRes.content[0].text

			expect(text).toContain('[database-migrations] Migration Timeline (2):')
			expect(text).toContain('#1 [001] migrations/001_init.sql (sql)')
			expect(text).toContain('#2 [002] migrations/002_drop_legacy.sql (sql)')
			expect(text).toContain('[database-drift] ORM vs Migration Schema Drift Warnings')
			expect(text).toContain('users.phone: missing-column-in-sql')
			expect(text).toContain('users.age: missing-column-in-orm')
			expect(text).toContain('users.email: nullability-mismatch')
			expect(text).toContain('sessions: missing-in-migrations')
			// Dropped table & internal migration bookkeeping table must NOT trigger missing-in-orm
			expect(text).not.toContain('legacy_audit: missing-in-orm')
			expect(text).not.toContain('_prisma_migrations: missing-in-orm')

			// Verify target filtering works across drift & timeline
			const filteredRes = await handleInspectProject({ scope: 'sql', target: 'sessions', cwd: fixtureDir })
			const filteredText = filteredRes.content[0].text
			expect(filteredText).toContain('sessions: missing-in-migrations')
			expect(filteredText).not.toContain('users.phone')
		})

		it('handles Prisma @map and virtual @relation fields without false drift and surfaces DDL extras in text mode', async () => {
			mkdirSync(join(fixtureDir, 'migrations'), { recursive: true })
			mkdirSync(join(fixtureDir, 'prisma'), { recursive: true })

			writeFileSync(
				join(fixtureDir, 'migrations/001_accounts.sql'),
				`CREATE TYPE account_tier AS ENUM ('free', 'pro');
CREATE TABLE accounts (
	id INT PRIMARY KEY,
	email_address VARCHAR(255) NOT NULL UNIQUE,
	tier account_tier NOT NULL
);
CREATE INDEX idx_accounts_email ON accounts (email_address);
CREATE TRIGGER trg_accounts_audit AFTER INSERT ON accounts FOR EACH ROW EXECUTE FUNCTION log_audit();
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "accounts_read" ON accounts FOR SELECT TO authenticated USING (true);`
			)

			writeFileSync(
				join(fixtureDir, 'prisma/schema.prisma'),
				`model Account {
	id           Int      @id
	emailAddress String   @unique @map("email_address")
	tier         account_tier
	posts        Post[]
	owner        Owner    @relation(fields: [id], references: [id])
	@@map("accounts")
}`
			)

			const res = await handleInspectProject({ scope: 'sql', cwd: fixtureDir })
			const text = res.content[0].text

			expect(text).toContain('+ index idx_accounts_email (email_address)')
			expect(text).toContain('+ trigger trg_accounts_audit (AFTER INSERT -> log_audit)')
			expect(text).toContain('+ rls: enabled')
			expect(text).toContain('+ policy accounts_read (SELECT -> authenticated)')
			expect(text).toContain('[database-enums] Enum Types (1):')
			expect(text).toContain('account_tier: free, pro')
			expect(text).not.toContain('[database-drift]')
		})
	})
})
