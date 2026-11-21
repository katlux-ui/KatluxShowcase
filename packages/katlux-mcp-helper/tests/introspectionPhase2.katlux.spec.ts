import { describe, it, expect, beforeEach } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {
	handleInspectProject as handleCoreInspectProject,
	clearWorkspaceIndexCache,
	setTestServerRoot,
	type IInspectProjectArgs
} from '@katlux/mcp-core'
import { analyzeRouteDataFilters, katluxEnricher } from '../src/index.js'

const handleInspectProject = (args: IInspectProjectArgs) =>
	handleCoreInspectProject(args, { enrichers: [katluxEnricher] })

describe('Katlux Helper Introspection Enrichment: Providers, DataFilters & End-to-End Slices', () => {
	let fixtureDir: string

	beforeEach(() => {
		clearWorkspaceIndexCache()
		fixtureDir = mkdtempSync(join(tmpdir(), 'katlux-helper-phase2-'))
		setTestServerRoot(fixtureDir)

		writeFileSync(
			join(fixtureDir, 'package.json'),
			JSON.stringify({
				name: 'phase2-app',
				dependencies: {
					vue: '^3.5.0',
					nuxt: '^3.15.0',
					'@katlux/toolkit': '^0.1.0-alpha.25',
					'@katlux/providers': '^0.1.0-alpha.25'
				}
			})
		)
		writeFileSync(join(fixtureDir, 'nuxt.config.ts'), 'export default defineNuxtConfig({})')

		mkdirSync(join(fixtureDir, 'database/migrations'), { recursive: true })
		mkdirSync(join(fixtureDir, 'database/seeds'), { recursive: true })
		writeFileSync(
			join(fixtureDir, 'database/schema.sql'),
			`CREATE TABLE "users" ("id" SERIAL PRIMARY KEY, "email" VARCHAR(255) UNIQUE NOT NULL);
CREATE TABLE "orders" ("order_id" SERIAL PRIMARY KEY, "user_id" INT NOT NULL REFERENCES "users"("id"), "total" DECIMAL(10, 2) NOT NULL);`
		)
		writeFileSync(
			join(fixtureDir, 'database/mysql_tables.sql'),
			'CREATE TABLE `products` (`id` INT AUTO_INCREMENT PRIMARY KEY, `name` VARCHAR(255) NOT NULL);'
		)
		writeFileSync(
			join(fixtureDir, 'database/migrations/004_add_tax_id.sql'),
			'ALTER TABLE orders ADD COLUMN tax_id VARCHAR(64) UNIQUE;'
		)
		writeFileSync(
			join(fixtureDir, 'database/seeds/seed.sql'),
			`INSERT INTO orders (user_id, total) VALUES (1, 150.00);
INSERT INTO orders (user_id, total) VALUES (2, 85.50);`
		)

		mkdirSync(join(fixtureDir, 'server/api/orders'), { recursive: true })
		mkdirSync(join(fixtureDir, 'server/api/products'), { recursive: true })
		mkdirSync(join(fixtureDir, 'server/services'), { recursive: true })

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
		writeFileSync(
			join(fixtureDir, 'server/services/OrderService.ts'),
			`import { sql } from 'sql-tag'
export class OrderService {
	static async listOrders() {
		return sql\`SELECT order_id, user_id, total, tax_id FROM orders\`
	}
}`
		)
		writeFileSync(
			join(fixtureDir, 'server/api/products/[id].get.ts'),
			`import { defineEventHandler } from 'h3'
export default defineEventHandler(async (event) => {
	const id = event.context.params?.id
	const product = await db.collection('products').findOne({ _id: id })
	const cached = await redis.get('products:' + id)
	return product || cached
})`
		)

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

		mkdirSync(join(fixtureDir, 'pages'), { recursive: true })
		writeFileSync(
			join(fixtureDir, 'pages/orders.vue'),
			`<template><div class="orders-page"><KDatatable :provider="ordersProvider" /></div></template>
<script setup lang="ts">
import { ordersProvider } from '~/composables/useOrders'
</script>`
		)
		writeFileSync(
			join(fixtureDir, 'pages/products.vue'),
			`<template><div class="products-page"><KTree :provider="productsProvider" /></div></template>
<script setup lang="ts">
import { productsProvider } from '~/composables/useProducts'
</script>`
		)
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

		const plainRoute = `export default defineEventHandler(() => ({ hello: 'world' }))`
		const check2 = analyzeRouteDataFilters('server/api/hello.ts', plainRoute)
		expect(check2.usesDataFilter).toBe(false)
	})

	it('resolves the full cross-stack slice from orders table through CAPIFlatServerDataProvider to Page', async () => {
		const res = await handleInspectProject({ scope: 'slice', target: 'orders', cwd: fixtureDir })
		const text = res.content[0].text

		expect(text).toContain('pages/orders.vue')
		expect(text).toContain('<KDatatable>')
		expect(text).toContain('boundTo: ordersProvider')
		expect(text).toContain('composables/useOrders.ts')
		expect(text).toContain('ordersProvider = CAPIFlatServerDataProvider')
		expect(text).toContain("apiUrl resolved '/api/orders/list' -> server/api/orders/list.post.ts")
		expect(text).toContain('(uses Katlux IDataFilter / pagination server utilities)')
		expect(text).toContain('database/migrations/004_add_tax_id.sql')
		expect(text).toContain('ADD COLUMN tax_id VARCHAR(64) UNIQUE')
	})

	it('resolves upward from tax_id target to orders table and ordersProvider within slice depth', async () => {
		const res = await handleInspectProject({ scope: 'slice', target: 'tax_id', cwd: fixtureDir })
		const text = res.content[0].text

		expect(text).toContain('orders')
		expect(text).toContain('database/migrations/004_add_tax_id.sql')
		expect(text).toContain('server/services/OrderService.ts')
		expect(text).toContain('ordersProvider')
	})

	it('links products tree page to API route and MongoDB collection', async () => {
		const res = await handleInspectProject({ scope: 'slice', target: 'products', cwd: fixtureDir })
		const text = res.content[0].text

		expect(text).toContain('pages/products.vue')
		expect(text).toContain('<KTree>')
		expect(text).toContain('composables/useProducts.ts')
		expect(text).toContain('server/api/products/[id].get.ts')
		expect(text).toContain('database/mysql_tables.sql (sql) -> table products')
		expect(text).toContain('mongodb')
	})
})

