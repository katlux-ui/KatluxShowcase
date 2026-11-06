import { describe, it, expect, beforeEach } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {
	handleInspectProject,
	clearWorkspaceIndexCache,
	analyzeSqlFile,
	analyzeEmbeddedQueries,
	analyzeRouteDataFilters
} from '../src/index.js'

describe('Katlux Project Introspection Phase 2: SQL & Server Data Layer (TASK-057-5)', () => {
	let fixtureDir: string

	beforeEach(() => {
		clearWorkspaceIndexCache()
		fixtureDir = mkdtempSync(join(tmpdir(), 'katlux-phase2-fixture-'))

		// 1. package.json & nuxt.config.ts
		writeFileSync(
			join(fixtureDir, 'package.json'),
			JSON.stringify({
				name: 'phase2-app',
				dependencies: {
					vue: '^3.5.0',
					nuxt: '^3.15.0',
					'@katlux/toolkit': '^0.1.0-alpha.24',
					'@katlux/providers': '^0.1.0-alpha.24'
				}
			})
		)
		writeFileSync(
			join(fixtureDir, 'nuxt.config.ts'),
			`export default defineNuxtConfig({})`
		)

		// 2. SQL schema & migrations
		mkdirSync(join(fixtureDir, 'database/migrations'), { recursive: true })
		mkdirSync(join(fixtureDir, 'database/seeds'), { recursive: true })

		// Initial schema (PostgreSQL / SQLite style)
		writeFileSync(
			join(fixtureDir, 'database/schema.sql'),
			`-- Initial Database Schema
CREATE TABLE "users" (
	"id" SERIAL PRIMARY KEY,
	"email" VARCHAR(255) UNIQUE NOT NULL,
	"role" VARCHAR(50) DEFAULT 'user',
	"created_at" TIMESTAMP NOT NULL
);

CREATE TABLE "orders" (
	"order_id" SERIAL PRIMARY KEY,
	"user_id" INT NOT NULL REFERENCES "users"("id"),
	"total" DECIMAL(10, 2) NOT NULL,
	"status" VARCHAR(50) NOT NULL
);

CREATE VIEW "order_summary" AS
SELECT order_id, total, status FROM orders;
`
		)

		// MySQL style table with backticks
		writeFileSync(
			join(fixtureDir, 'database/mysql_tables.sql'),
			`CREATE TABLE \`products\` (
	\`id\` INT AUTO_INCREMENT PRIMARY KEY,
	\`sku\` VARCHAR(64) UNIQUE NOT NULL,
	\`name\` VARCHAR(255) NOT NULL,
	\`price\` DECIMAL(10, 2) NOT NULL
);`
		)

		// Migration 004 adding tax_id (ALTER TABLE)
		writeFileSync(
			join(fixtureDir, 'database/migrations/004_add_tax_id.sql'),
			`-- Migration: Add customer tax ID to orders
ALTER TABLE orders ADD COLUMN tax_id VARCHAR(64) UNIQUE;
`
		)

		// Seed file with fake secrets to verify strict non-disclosure
		writeFileSync(
			join(fixtureDir, 'database/seeds/seed.sql'),
			`INSERT INTO users (email, role) VALUES ('admin@example.com', 'admin');
INSERT INTO users (email, role) VALUES ('guest@example.com', 'guest');
INSERT INTO orders (user_id, total, status) VALUES (1, 150.00, 'CONFIDENTIAL_SECRET_TOKEN_DO_NOT_LEAK_12345');
INSERT INTO orders (user_id, total, status) VALUES (2, 85.50, 'SUPER_SECRET_PAYLOAD_99999');
`
		)

		// 3. Server API routes & Services
		mkdirSync(join(fixtureDir, 'server/api/orders'), { recursive: true })
		mkdirSync(join(fixtureDir, 'server/api/products'), { recursive: true })
		mkdirSync(join(fixtureDir, 'server/services'), { recursive: true })

		// Route: server/api/orders/list.post.ts with Katlux IDataFilter
		writeFileSync(
			join(fixtureDir, 'server/api/orders/list.post.ts'),
			`import { defineEventHandler } from 'h3'
import { applyDataFilters, type IDataFilter } from '@katlux/providers'
import { OrderService } from '../../services/OrderService'

export default defineEventHandler(async (event) => {
	const body = await readBody(event)
	const filters: IDataFilter[] = body.filters || []
	const orders = await OrderService.listOrders()
	return applyDataFilters(orders, filters)
})`
		)

		// OrderService: queries "orders" table via sql tagged template
		writeFileSync(
			join(fixtureDir, 'server/services/OrderService.ts'),
			`import { sql } from 'sql-tag'

export class OrderService {
	static async listOrders() {
		return sql\`SELECT order_id, user_id, total, status, tax_id FROM orders\`
	}
}`
		)

		// Route: server/api/products/[id].get.ts using MongoDB / Firestore / NoSQL
		writeFileSync(
			join(fixtureDir, 'server/api/products/[id].get.ts'),
			`import { defineEventHandler } from 'h3'

export default defineEventHandler(async (event) => {
	const id = event.context.params?.id
	// Query MongoDB collection
	const product = await db.collection('products').findOne({ _id: id })
	// Also check redis cache
	const cached = await redis.get('products:' + id)
	return product || cached
})`
		)

		// 4. Composables & Providers
		mkdirSync(join(fixtureDir, 'composables'), { recursive: true })
		writeFileSync(
			join(fixtureDir, 'composables/useOrders.ts'),
			`import { CAPIFlatServerDataProvider } from '@katlux/providers'

export const ordersProvider = new CAPIFlatServerDataProvider({
	apiUrl: '/api/orders/list',
	pageSize: 25,
	idKey: 'order_id'
})`
		)

		writeFileSync(
			join(fixtureDir, 'composables/useProducts.ts'),
			`import { CAPIFlatServerDataProvider } from '@katlux/providers'

export const productsProvider = new CAPIFlatServerDataProvider({
	apiUrl: '/api/products',
	idKey: 'id'
})`
		)

		// 5. Pages
		mkdirSync(join(fixtureDir, 'pages'), { recursive: true })
		writeFileSync(
			join(fixtureDir, 'pages/orders.vue'),
			`<template>
	<div class="orders-page">
		<KDatatable :provider="ordersProvider" />
	</div>
</template>

<script setup lang="ts">
import { ordersProvider } from '~/composables/useOrders'
</script>`
		)

		writeFileSync(
			join(fixtureDir, 'pages/products.vue'),
			`<template>
	<div class="products-page">
		<KTree :provider="productsProvider" />
	</div>
</template>

<script setup lang="ts">
import { productsProvider } from '~/composables/useProducts'
</script>`
		)
	})

	describe('1. SQL DDL Extraction Unit Tests', () => {
		it('extracts PostgreSQL / SQLite tables, columns, primary keys, and foreign keys', () => {
			const sql = `
			CREATE TABLE "users" (
				"id" SERIAL PRIMARY KEY,
				"email" VARCHAR(255) UNIQUE NOT NULL,
				"tenant_id" INT REFERENCES "tenants"("id")
			);
			CREATE VIEW "active_users" AS SELECT * FROM users;
			`
			const res = analyzeSqlFile('schema.sql', sql)
			expect(res.tables.length).toBe(2)

			const usersTable = res.tables.find(t => t.name === 'users')
			expect(usersTable).toBeDefined()
			expect(usersTable?.kind).toBe('table')
			expect(usersTable?.source).toBe('sql')

			const idCol = usersTable?.columns.find(c => c.name === 'id')
			expect(idCol?.isPrimaryKey).toBe(true)

			const emailCol = usersTable?.columns.find(c => c.name === 'email')
			expect(emailCol?.isUnique).toBe(true)
			expect(emailCol?.isNullable).toBe(false)

			const tenantCol = usersTable?.columns.find(c => c.name === 'tenant_id')
			expect(tenantCol?.isForeignKey).toBe(true)
			expect(tenantCol?.references).toBe('tenants.id')

			const activeUsersView = res.tables.find(t => t.name === 'active_users')
			expect(activeUsersView?.kind).toBe('view')
		})

		it('extracts MySQL tables with backticks and table-level constraints', () => {
			const sql = `
			CREATE TABLE \`orders\` (
				\`order_id\` INT AUTO_INCREMENT,
				\`user_id\` INT NOT NULL,
				\`total\` DECIMAL(10, 2),
				PRIMARY KEY (\`order_id\`),
				FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
			);
			`
			const res = analyzeSqlFile('mysql.sql', sql)
			expect(res.tables.length).toBe(1)
			const table = res.tables[0]
			expect(table.name).toBe('orders')

			const pk = table.columns.find(c => c.name === 'order_id')
			expect(pk?.isPrimaryKey).toBe(true)

			const fk = table.columns.find(c => c.name === 'user_id')
			expect(fk?.isForeignKey).toBe(true)
			expect(fk?.references).toBe('users.id')
		})

		it('extracts ALTER TABLE operations with exact column identifiers', () => {
			const sql = `
			ALTER TABLE orders ADD COLUMN tax_id VARCHAR(64) UNIQUE;
			ALTER TABLE users DROP COLUMN old_col;
			`
			const res = analyzeSqlFile('migrations/004.sql', sql)
			expect(res.alterations.length).toBe(2)

			expect(res.alterations[0].tableName).toBe('orders')
			expect(res.alterations[0].kind).toBe('add-column')
			expect(res.alterations[0].columnName).toBe('tax_id')
			expect(res.alterations[0].columnType).toBe('VARCHAR(64)')

			expect(res.alterations[1].tableName).toBe('users')
			expect(res.alterations[1].kind).toBe('drop-column')
			expect(res.alterations[1].columnName).toBe('old_col')
		})

		it('summarizes INSERT statements count and NEVER reveals seed values or secrets', () => {
			const sql = `
			INSERT INTO users (email, secret) VALUES ('admin@corp.com', 'SECRET_PASSWORD_VAL_123');
			INSERT INTO users (email, secret) VALUES ('user@corp.com', 'SECRET_PASSWORD_VAL_456');
			INSERT INTO orders (id, total) VALUES (1, 100);
			`
			const res = analyzeSqlFile('seeds/seed.sql', sql)
			expect(res.seedInserts['users']).toBe(2)
			expect(res.seedInserts['orders']).toBe(1)

			const resStr = JSON.stringify(res)
			expect(resStr).not.toContain('SECRET_PASSWORD_VAL_123')
			expect(resStr).not.toContain('SECRET_PASSWORD_VAL_456')
			expect(resStr).not.toContain('admin@corp.com')
		})
	})

	describe('2. Embedded SQL & NoSQL Extraction Unit Tests', () => {
		it('extracts tagged template sql and function query calls', () => {
			const code = `
			const rows = await sql\`SELECT id, name FROM products WHERE active = true\`
			await db.query("UPDATE inventory SET stock = stock - 1 WHERE id = 1")
			await knex.raw('DELETE FROM old_logs WHERE created_at < NOW()')
			`
			const res = analyzeEmbeddedQueries('server/repo.ts', code)
			expect(res.queries.length).toBe(3)

			expect(res.queries[0].target).toBe('products')
			expect(res.queries[0].operation).toBe('SELECT')
			expect(res.queries[0].confidence).toBe('resolved')

			expect(res.queries[1].target).toBe('inventory')
			expect(res.queries[1].operation).toBe('UPDATE')

			expect(res.queries[2].target).toBe('old_logs')
			expect(res.queries[2].operation).toBe('DELETE')
		})

		it('extracts NoSQL operations (MongoDB, Firestore, Supabase, Redis)', () => {
			const code = `
			const users = await db.collection('customers').find({ active: true }).toArray()
			const doc = await firestore.collection('invoices').get()
			const res = await supabase.from('audit_events').select('*')
			const token = await redis.get('session:user_123')
			`
			const res = analyzeEmbeddedQueries('server/nosql.ts', code)
			expect(res.queries.length).toBe(4)

			const mongo = res.queries.find(q => q.kind === 'mongodb')
			expect(mongo?.target).toBe('customers')
			expect(mongo?.operation).toBe('find')

			const firestore = res.queries.find(q => q.kind === 'firestore')
			expect(firestore?.target).toBe('invoices')

			const supabase = res.queries.find(q => q.kind === 'supabase')
			expect(supabase?.target).toBe('audit_events')

			const redis = res.queries.find(q => q.kind === 'redis')
			expect(redis?.target).toBe('session:*')
			expect(redis?.operation).toBe('get')
		})

		it('detects server route Katlux IDataFilter / pagination utility imports', () => {
			const routeWithFilters = `
			import { applyDataFilters, type IDataFilter } from '@katlux/providers'
			export default defineEventHandler((event) => {
				return applyDataFilters([], [])
			})
			`
			const check1 = analyzeRouteDataFilters('server/api/list.ts', routeWithFilters)
			expect(check1.usesDataFilter).toBe(true)
			expect(check1.filterImports).toContain('applyDataFilters')
			expect(check1.filterImports).toContain('IDataFilter')

			const plainRoute = `
			export default defineEventHandler(() => ({ hello: 'world' }))
			`
			const check2 = analyzeRouteDataFilters('server/api/hello.ts', plainRoute)
			expect(check2.usesDataFilter).toBe(false)
		})
	})

	describe('3. End-to-End Tool Inspection: scope: "sql"', () => {
		it('lists database tables, views, alterations and seed counts', async () => {
			const res = await handleInspectProject({
				scope: 'sql',
				cwd: fixtureDir
			})
			const text = res.content[0].text

			// Tables
			expect(text).toContain('users')
			expect(text).toContain('orders')
			expect(text).toContain('products')
			expect(text).toContain('view order_summary')

			// Alteration
			expect(text).toContain('+ altered in database/migrations/004_add_tax_id.sql')
			expect(text).toContain('ADD COLUMN tax_id VARCHAR(64) UNIQUE')

			// Seed data count
			expect(text).toContain('+ seed data: 2 INSERT statements')

			// Strict security assertion: fake secret tokens NEVER leak
			expect(text).not.toContain('CONFIDENTIAL_SECRET_TOKEN_DO_NOT_LEAK_12345')
			expect(text).not.toContain('SUPER_SECRET_PAYLOAD_99999')
		})

		it('filters database scope by target keyword', async () => {
			const res = await handleInspectProject({
				scope: 'sql',
				target: 'tax_id',
				cwd: fixtureDir
			})
			const text = res.content[0].text

			expect(text).toContain('orders')
			expect(text).toContain('004_add_tax_id.sql')
			expect(text).toContain('tax_id')
			// Other tables should not be included
			expect(text).not.toContain('view order_summary')
		})

		it('outputs clean structured json format', async () => {
			const res = await handleInspectProject({
				scope: 'sql',
				format: 'json',
				cwd: fixtureDir
			})
			const json = JSON.parse(res.content[0].text)

			expect(json.totalTables).toBeGreaterThanOrEqual(3)
			expect(json.tables.some((t: any) => t.table.name === 'orders')).toBe(true)
		})
	})

	describe('4. End-to-End Scenario S2: Tax ID in Orders Table', () => {
		it('resolves the full cross-stack slice from orders table to Page & Component', async () => {
			const res = await handleInspectProject({
				scope: 'slice',
				target: 'orders',
				cwd: fixtureDir
			})
			const text = res.content[0].text

			// UI Component & Page
			expect(text).toContain('pages/orders.vue')
			expect(text).toContain('<KDatatable>')
			expect(text).toContain('boundTo: ordersProvider')

			// Provider
			expect(text).toContain('composables/useOrders.ts')
			expect(text).toContain('ordersProvider = CAPIFlatServerDataProvider')
			expect(text).toContain("apiUrl resolved '/api/orders/list' -> server/api/orders/list.post.ts")

			// Server API Route
			expect(text).toContain('server/api/orders/list.post.ts -> POST /api/orders/list')
			expect(text).toContain('(uses Katlux IDataFilter / pagination server utilities)')

			// Service with embedded query
			expect(text).toContain('server/services/OrderService.ts')

			// Database Schema
			expect(text).toContain('database/schema.sql (sql) -> table orders')
			expect(text).toContain('order_id: SERIAL [PK]')
			expect(text).toContain('user_id: INT [ref: users.id]')

			// Alteration
			expect(text).toContain('+ altered in database/migrations/004_add_tax_id.sql')
			expect(text).toContain('ADD COLUMN tax_id VARCHAR(64) UNIQUE')

			// Seed data count
			expect(text).toContain('+ seed data: 2 INSERT statements')

			// Never leaks secrets
			expect(text).not.toContain('CONFIDENTIAL_SECRET_TOKEN_DO_NOT_LEAK_12345')
		})

		it('resolves upward from tax_id target to the orders table and UI page', async () => {
			const res = await handleInspectProject({
				scope: 'slice',
				target: 'tax_id',
				cwd: fixtureDir
			})
			const text = res.content[0].text

			expect(text).toContain('orders')
			expect(text).toContain('database/migrations/004_add_tax_id.sql')
			expect(text).toContain('pages/orders.vue')
			expect(text).toContain('ordersProvider')
		})
	})

	describe('5. End-to-End Scenario S3: Products Route to Database/NoSQL', () => {
		it('links products tree page to API route, MongoDB collection, and Redis cache', async () => {
			const res = await handleInspectProject({
				scope: 'slice',
				target: 'products',
				cwd: fixtureDir
			})
			const text = res.content[0].text

			// UI Component & Page
			expect(text).toContain('pages/products.vue')
			expect(text).toContain('<KTree>')

			// Provider & Route
			expect(text).toContain('composables/useProducts.ts')
			expect(text).toContain('server/api/products/[id].get.ts')

			// Database / NoSQL
			expect(text).toContain('database/mysql_tables.sql (sql) -> table products')
			expect(text).toContain('server/api/products/[id].get.ts')
			expect(text).toContain('mongodb')
			expect(text).toContain('products')
		})
	})
})

