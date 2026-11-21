import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {
	handleInspectProject as handleCoreInspectProject,
	clearWorkspaceIndexCache,
	analyzeOrmAndDatabase,
	analyzeTypesAndClasses,
	setTestServerRoot,
	type IInspectProjectArgs
} from '@katlux/mcp-core'
import { checkPresetContractDrift, katluxEnricher } from '../src/index.js'

const handleInspectProject = (args: IInspectProjectArgs) =>
	handleCoreInspectProject(args, { enrichers: [katluxEnricher] })

describe('Katlux Project Introspection Phase 3 (TASK-057-6)', () => {
	let fixtureDir: string

	beforeEach(() => {
		clearWorkspaceIndexCache()
		fixtureDir = mkdtempSync(join(tmpdir(), 'katlux-phase3-fixture-'))
		setTestServerRoot(fixtureDir)

		// 1. package.json & nuxt.config.ts
		writeFileSync(
			join(fixtureDir, 'package.json'),
			JSON.stringify({
				name: 'phase3-app',
				dependencies: {
					vue: '^3.5.0',
					nuxt: '^3.15.0',
					'@katlux/toolkit': '^0.1.0-alpha.24',
					'@katlux/providers': '^0.1.0-alpha.24',
					'@katlux/preset-modern': '^0.1.0-alpha.24',
					drizzle: '^0.30.0',
					mongoose: '^8.0.0'
				}
			})
		)
		writeFileSync(
			join(fixtureDir, 'nuxt.config.ts'),
			`import { defineNuxtConfig } from 'nuxt/config'\nexport default defineNuxtConfig({ katlux: { preset: 'modern' } })`
		)

		// 2. ORM & DB Schemas: Drizzle, Prisma, Kysely, Mongoose
		mkdirSync(join(fixtureDir, 'server/db'), { recursive: true })
		mkdirSync(join(fixtureDir, 'server/models'), { recursive: true })
		mkdirSync(join(fixtureDir, 'prisma'), { recursive: true })

		// Drizzle schema
		writeFileSync(
			join(fixtureDir, 'server/db/drizzleSchema.ts'),
			`import { pgTable, serial, text, varchar, integer } from 'drizzle-orm/pg-core'

export const orders = pgTable('orders', {
	id: serial('id').primaryKey(),
	taxId: varchar('tax_id', { length: 64 }).unique(),
	customerName: text('customer_name').notNull(),
	total: integer('total').default(100)
})
`
		)

		// Prisma schema
		writeFileSync(
			join(fixtureDir, 'prisma/schema.prisma'),
			`datasource db {
	provider = "postgresql"
	url      = env("DATABASE_URL")
}

model User {
	id        Int      @id @default(autoincrement())
	email     String   @unique
	name      String?
	posts     Post[]
	@@map("users")
}

model Post {
	id        Int      @id
	title     String
	authorId  Int
	author    User     @relation(fields: [authorId], references: [id])
}
`
		)

		// Kysely schema
		writeFileSync(
			join(fixtureDir, 'server/db/kyselySchema.ts'),
			`export interface Database {
	customers: CustomerTable
}

export interface CustomerTable {
	id: Generated<number>
	companyName: string
	vatNumber?: string
}
`
		)

		// Mongoose (NoSQL) schema & model
		writeFileSync(
			join(fixtureDir, 'server/models/Product.ts'),
			`import mongoose, { Schema } from 'mongoose'

const productSchema = new Schema({
	title: { type: String, required: true },
	sku: { type: String, unique: true },
	category: { type: Schema.Types.ObjectId, ref: 'Category' },
	price: Number
})

export const Product = mongoose.model('Product', productSchema, 'products_collection')
`
		)

		// 3. Types, Interfaces, and Services
		mkdirSync(join(fixtureDir, 'types'), { recursive: true })
		mkdirSync(join(fixtureDir, 'server/services'), { recursive: true })

		writeFileSync(
			join(fixtureDir, 'types/orders.ts'),
			`/**
 * Order row interface for Datatable representation.
 */
export interface IOrderRow {
	id: string
	taxId?: string
	customerName: string
	total: number
	status: 'pending' | 'completed' | 'cancelled'
}

/**
 * @deprecated Use IOrderRow instead.
 */
export interface ILegacyOrder {
	legacyId: number
	rawTitle: string
}

export type TOrderStatus = 'pending' | 'completed' | 'cancelled'

export enum EOrderCategory {
	Retail = 'retail',
	Wholesale = 'wholesale'
}
`
		)

		// Unrelated type (should be filtered out when target is omitted)
		writeFileSync(
			join(fixtureDir, 'types/unrelated.ts'),
			`export interface IInternalMathHelper {
	matrixSize: number
	compute(): void
}
`
		)

		// Service class used by API route
		writeFileSync(
			join(fixtureDir, 'server/services/OrderService.ts'),
			`import type { IOrderRow } from '../../types/orders'

export class OrderService {
	public async getOrders(): Promise<IOrderRow[]> {
		return []
	}

	public async createOrder(data: Partial<IOrderRow>): Promise<IOrderRow> {
		return {} as any
	}
}
`
		)

		// 4. Server API Route importing Service & DB Schema
		mkdirSync(join(fixtureDir, 'server/api/orders'), { recursive: true })
		writeFileSync(
			join(fixtureDir, 'server/api/orders/list.post.ts'),
			`import { OrderService } from '../../services/OrderService'
import { orders } from '../../db/drizzleSchema'

export default defineEventHandler(async () => {
	const svc = new OrderService()
	return await svc.getOrders()
})
`
		)

		// 5. Composable with DataProvider generic binding: new CAPIFlatServerDataProvider<IOrderRow>()
		mkdirSync(join(fixtureDir, 'composables'), { recursive: true })
		writeFileSync(
			join(fixtureDir, 'composables/useOrders.ts'),
			`import type { IOrderRow } from '../types/orders'

export const useOrders = () => {
	const ordersProvider = new CAPIFlatServerDataProvider<IOrderRow>({
		apiUrl: '/api/orders/list',
		pageSize: 20
	})
	return { ordersProvider }
}
`
		)

		// 6. Pages using KDatatable bound to useOrders
		mkdirSync(join(fixtureDir, 'pages'), { recursive: true })
		writeFileSync(
			join(fixtureDir, 'pages/orders.vue'),
			`<template lang="pug">
.orders-page
  h1 Orders Overview
  KDatatable(
    :data-provider="ordersProvider"
    :columns="columns"
    class="orders-table"
  )
</template>

<script setup lang="ts">
import { useOrders } from '~/composables/useOrders'
import type { IOrderRow } from '~/types/orders'

const { ordersProvider } = useOrders()
const columns = [
  { key: 'id', title: 'Order ID' },
  { key: 'taxId', title: 'Tax ID' }
]
</script>

<style lang="scss" scoped>
.orders-page {
  --k-datatable-header-bg: #f8fafc;
  --k-invalid-custom-token: #ff0000;
  color: var(--font-color-primary);
}
</style>
`
		)

		// 7. Preset Overrides: local preset and workspace preset
		mkdirSync(join(fixtureDir, 'presets/custom/components/KAlert'), { recursive: true })
		writeFileSync(
			join(fixtureDir, 'presets/custom/components/KAlert/KAlert.vue'),
			`<template lang="pug">
.custom-alert
  span {{ title }}
</template>

<script setup lang="ts">
defineProps<{
  title?: string
  dismissible?: boolean
}>()
// Intentionally missing update:modelValue emit to test contract drift
defineEmits<{
  (e: 'close'): void
}>()
</script>

<style lang="scss">
.custom-alert {
  --k-alert-bg: #eef2ff;
}
</style>
`
		)

		mkdirSync(join(fixtureDir, 'packages/katlux-preset-modern/src/runtime/components/KDatatable'), { recursive: true })
		writeFileSync(
			join(fixtureDir, 'packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue'),
			`<template lang="pug">
.modern-datatable
  slot
</template>

<script setup lang="ts">
defineProps<{
  modelValue?: any
  columns?: any[]
  dataProvider?: any
}>()
defineEmits<{
  (e: 'update:modelValue', val: any): void
}>()
</script>
`
		)

		// Preset CSS variables file
		mkdirSync(join(fixtureDir, 'presets/custom'), { recursive: true })
		writeFileSync(
			join(fixtureDir, 'presets/custom/css-variables.scss'),
			`[data-preset~="custom"] {
  --k-datatable-header-bg: #f1f5f9;
  --k-alert-bg: #e0e7ff;
}
`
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

	describe('1. ORM & NoSQL Model Schemas', () => {
		it('extracts Drizzle pgTable schema with types and constraints (no default values)', () => {
			const drizzleCode = `
export const orders = pgTable('orders', {
	id: serial('id').primaryKey(),
	taxId: varchar('tax_id', { length: 64 }).unique(),
	customerName: text('customer_name').notNull(),
	total: integer('total').default(100)
})
`
			const res = analyzeOrmAndDatabase('server/db/schema.ts', drizzleCode)
			expect(res.tables).toHaveLength(1)
			const table = res.tables[0]
			expect(table.name).toBe('orders')
			expect(table.source).toBe('drizzle')
			expect(table.columns).toHaveLength(4)

			expect(table.columns[0]).toEqual({
				name: 'id',
				type: 'serial',
				isPrimaryKey: true,
				isUnique: undefined,
				isForeignKey: undefined,
				references: undefined,
				isNullable: false
			})
			expect(table.columns[1].name).toBe('tax_id')
			expect(table.columns[1].isUnique).toBe(true)
			expect(table.columns[2].name).toBe('customer_name')
			expect(table.columns[2].isNullable).toBe(false)
			expect(table.columns[3].name).toBe('total')
			// Strict security: default value 100 must NEVER appear in column output
			expect(JSON.stringify(table)).not.toContain('100')
		})

		it('extracts Prisma schema models and relation references', () => {
			const prismaCode = `
model User {
	id    Int     @id @default(autoincrement())
	email String  @unique
	posts Post[]
	@@map("users")
}
`
			const res = analyzeOrmAndDatabase('prisma/schema.prisma', prismaCode)
			expect(res.tables).toHaveLength(1)
			const table = res.tables[0]
			expect(table.name).toBe('users')
			expect(table.source).toBe('prisma')
			expect(table.columns[0].isPrimaryKey).toBe(true)
			expect(table.columns[1].isUnique).toBe(true)
			// Strict security: default autoincrement() must never be leaked
			expect(JSON.stringify(table)).not.toContain('autoincrement')
		})

		it('extracts Kysely Database interface and table types', () => {
			const kyselyCode = `
export interface Database {
	customers: CustomerTable
}
export interface CustomerTable {
	id: Generated<number>
	companyName: string
}
`
			const res = analyzeOrmAndDatabase('server/db/kysely.ts', kyselyCode)
			expect(res.tables).toHaveLength(1)
			expect(res.tables[0].name).toBe('customers')
			expect(res.tables[0].columns[0].name).toBe('id')
			expect(res.tables[0].columns[0].isPrimaryKey).toBe(true)
		})

		it('extracts Mongoose (NoSQL) collection with types and references', () => {
			const mongooseCode = `
const productSchema = new Schema({
	title: { type: String, required: true },
	sku: { type: String, unique: true },
	author: { type: Schema.Types.ObjectId, ref: 'User' }
})
export const Product = mongoose.model('Product', productSchema, 'products')
`
			const res = analyzeOrmAndDatabase('server/models/Product.ts', mongooseCode)
			expect(res.tables).toHaveLength(1)
			const coll = res.tables[0]
			expect(coll.name).toBe('products')
			expect(coll.kind).toBe('collection')
			expect(coll.source).toBe('mongoose')
			expect(coll.columns.find(c => c.name === 'sku')?.isUnique).toBe(true)
			expect(coll.columns.find(c => c.name === 'author')?.references).toBe('User')
		})

		it('returns shared table/collection format via katlux_inspect_project scope="sql"', async () => {
			const res = await handleInspectProject({
				scope: 'sql',
				cwd: fixtureDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('[database] server/db/drizzleSchema.ts (drizzle)')
			expect(text).toContain('table orders (4 columns/fields)')
			expect(text).toContain('tax_id: varchar [unique, nullable]')
			expect(text).toContain('[database] prisma/schema.prisma (prisma)')
			expect(text).toContain('[database] server/models/Product.ts (mongoose)')
			expect(text).toContain('collection products_collection')
			// Strict security: no default values
			expect(text).not.toContain('100')
			expect(text).not.toContain('autoincrement')
		})
	})

	describe('2. Presets, Stylings & Tokens (scope: "presets")', () => {
		it('detects contract drift on preset component overrides', () => {
			// KAlert contract requires emit 'update:modelValue'
			const drift = checkPresetContractDrift('KAlert', ['title', 'dismissible'], ['close'])
			expect(drift.matches).toBe(false)
			expect(drift.warnings).toContain('missing emit "update:modelValue"')

			// When contract matches
			const validDrift = checkPresetContractDrift('KAlert', ['title'], ['update:modelValue', 'close'])
			expect(validDrift.matches).toBe(true)
		})

		it('lists active preset, overrides, contract drift, and unknown tokens in scope="presets"', async () => {
			const res = await handleInspectProject({
				scope: 'presets',
				cwd: fixtureDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text

			// Active preset & cascade
			expect(text).toContain('Active Preset: modern')
			expect(text).toContain('cascade: modern -> default')

			// Discovered presets (local + workspace)
			expect(text).toContain('modern: packages/katlux-preset-modern (workspace package)')
			expect(text).toContain('custom: presets/custom')

			// Overrides
			expect(text).toContain('<KAlert>')
			expect(text).toContain('! contract drift: missing emit "update:modelValue"')
			expect(text).toContain('<KDatatable>')
			expect(text).toContain('matches preset-contracts.manifest.json')

			// Tokens & unknown tokens
			expect(text).toContain('--k-datatable-header-bg')
			expect(text).toContain('! Unknown Design Tokens')
			expect(text).toContain('--k-invalid-custom-token')
		})

		it('filters presets output when target token is specified', async () => {
			const res = await handleInspectProject({
				scope: 'presets',
				target: '--k-datatable-header-bg',
				cwd: fixtureDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('--k-datatable-header-bg')
			// Should filter out unrelated tokens
			expect(text).not.toContain('--k-alert-bg')
		})
	})

	describe('3. Classes, Interfaces & Katlux-Related Types (scope: "types")', () => {
		it('extracts interfaces and classes with signatures only (no method bodies)', () => {
			const code = `
export interface IOrderRow {
	id: string
	total: number
}

export class OrderService {
	public async getOrders(query: string): Promise<IOrderRow[]> {
		const result = []
		console.log('internal implementation body')
		return result
	}
}
`
			const res = analyzeTypesAndClasses('types.ts', code)
			expect(res.types).toHaveLength(2)

			const iface = res.types.find(t => t.name === 'IOrderRow')
			expect(iface?.kind).toBe('interface')
			expect(iface?.members).toHaveLength(2)

			const cls = res.types.find(t => t.name === 'OrderService')
			expect(cls?.kind).toBe('class')
			expect(cls?.members).toHaveLength(1)
			expect(cls?.members?.[0].signature).toBe('(query: string) => Promise<IOrderRow[]>')
			// Method body must NOT be included in member signature
			expect(JSON.stringify(cls)).not.toContain('internal implementation body')
		})

		it('surfaces JSDoc @deprecated on symbols', () => {
			const code = `
/**
 * @deprecated Use ModernOrder instead.
 */
export interface LegacyOrder {
	id: number
}
`
			const res = analyzeTypesAndClasses('types.ts', code)
			expect(res.types[0].deprecated).toBe('Use ModernOrder instead.')
		})

		it('returns only Katlux-connected types when target is omitted', async () => {
			const res = await handleInspectProject({
				scope: 'types',
				cwd: fixtureDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text

			// IOrderRow is connected via new CAPIFlatServerDataProvider<IOrderRow>()
			expect(text).toContain('interface IOrderRow')
			expect(text).toContain('used by: composables/useOrders.ts')

			// OrderService is connected via route import
			expect(text).toContain('class OrderService')
			expect(text).toContain('used by: server/api/orders/list.post.ts')

			// Unrelated type must be excluded
			expect(text).not.toContain('IInternalMathHelper')
		})

		it('allows querying any project type with target', async () => {
			const res = await handleInspectProject({
				scope: 'types',
				target: 'IInternalMathHelper',
				cwd: fixtureDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('interface IInternalMathHelper')
			expect(text).toContain('matrixSize: number')
		})

		it('surfaces deprecated types in scope="types"', async () => {
			const res = await handleInspectProject({
				scope: 'types',
				target: 'ILegacyOrder',
				cwd: fixtureDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('interface ILegacyOrder')
			expect(text).toContain('[deprecated: Use IOrderRow instead.]')
		})
	})

	describe('4. Bidirectional Cross-Stack Graph & Slice Traversal', () => {
		it('resolves upward slice from DB table to route, provider, component, and page', async () => {
			// Querying database table "orders"
			const res = await handleInspectProject({
				scope: 'slice',
				target: 'orders',
				cwd: fixtureDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text

			// Must resolve all layers in the chain:
			// Page
			expect(text).toContain('pages/orders.vue')
			expect(text).toContain('<KDatatable>')
			// Provider
			expect(text).toContain('composables/useOrders.ts')
			expect(text).toContain('ordersProvider = CAPIFlatServerDataProvider')
			// API Route
			expect(text).toContain('server/api/orders/list.post.ts')
			// DB Schema
			expect(text).toContain('server/db/drizzleSchema.ts (drizzle)')
			expect(text).toContain('table orders')
		})

		it('resolves upward slice from Type (IOrderRow) to Provider, Component, and Page', async () => {
			const res = await handleInspectProject({
				scope: 'slice',
				target: 'IOrderRow',
				cwd: fixtureDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text

			expect(text).toContain('types/orders.ts')
			expect(text).toContain('interface IOrderRow')
			expect(text).toContain('composables/useOrders.ts')
			expect(text).toContain('pages/orders.vue')
		})

		it('includes stylings and design tokens in slice', async () => {
			const res = await handleInspectProject({
				scope: 'slice',
				target: 'orders.vue',
				cwd: fixtureDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text

			expect(text).toContain('Stylings & Design Tokens:')
			expect(text).toContain('--k-datatable-header-bg')
		})

		it('answers Scenario S5 (preset question) cleanly from scope="presets"', async () => {
			const res = await handleInspectProject({
				scope: 'presets',
				cwd: fixtureDir
			})
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('Active Preset: modern')
			expect(text).toContain('Preset Component Overrides')
			expect(text).toContain('contract drift')
			// Size should be well under 800 tokens (< 3400 chars)
			expect(text.length).toBeLessThan(3400)
		})
	})
})
