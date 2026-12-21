import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {
	analyzeServerRoutes,
	extractClientHttpCalls,
	analyzeTypesAndClasses,
	handleInspectProject,
	clearWorkspaceIndexCache,
	setTestServerRoot
} from '../src/index.js'

describe('Client HTTP API callers, server route contracts, and non-Nuxt framework routes', () => {
	let fixtureDir: string

	beforeEach(() => {
		clearWorkspaceIndexCache()
		fixtureDir = mkdtempSync(join(tmpdir(), 'katlux-http-routes-'))
		setTestServerRoot(fixtureDir)
	})

	afterEach(() => {
		setTestServerRoot(process.cwd())
		clearWorkspaceIndexCache()
		rmSync(fixtureDir, { recursive: true, force: true })
	})

	describe('1. Client HTTP call extraction', () => {
		it('extracts $fetch, useFetch, useAsyncData, fetch, and axios calls with methods, URLs, line numbers, and caller scopes', () => {
			const vueContent = [
				'<template>',
				'  <button @click="$fetch(\'/api/ping\', { method: \'POST\' })">Ping</button>',
				'</template>',
				'<script setup lang="ts">',
				'// $fetch("/api/ignored-comment")',
				'const { data: initial } = await useFetch(\'/api/orders\')',
				'const { data: item } = await useLazyFetch(() => `/api/products/${productId.value}`)',
				'const { data: asyncOrders } = await useAsyncData(\'orders-cache\', () => $fetch(\'/api/orders/list\', { method: \'POST\' }))',
				'async function loadReport(id: string) {',
				'  const res = await fetch(\'/api/reports/\' + id)',
				'  await window.fetch(\'/api/audit\', { method: \'DELETE\' })',
				'  await axios.post<ReportDto>(\'/api/reports\', { id })',
				'  await axios({ url: \'/api/reports/summary\', method: \'patch\' })',
				'  return myClient.fetch(\'/not-global-fetch\')',
				'}',
				'</script>'
			].join('\n')

			const typesRes = analyzeTypesAndClasses('pages/dashboard.vue', vueContent)
			const calls = extractClientHttpCalls('pages/dashboard.vue', vueContent, typesRes.types)

			expect(calls.some(c => c.url === '/api/ignored-comment')).toBe(false)
			expect(calls.some(c => c.url === '/not-global-fetch')).toBe(false)
			expect(calls.some(c => c.url === 'orders-cache')).toBe(false)

			const pingCall = calls.find(c => c.url === '/api/ping')
			expect(pingCall).toMatchObject({ callee: '$fetch', method: 'POST', lineStart: 2, lineEnd: 2 })

			const useFetchCall = calls.find(c => c.callee === 'useFetch')
			expect(useFetchCall).toMatchObject({ url: '/api/orders', lineStart: 6, lineEnd: 6 })

			const lazyFetchCall = calls.find(c => c.callee === 'useLazyFetch')
			expect(lazyFetchCall).toMatchObject({
				url: '/api/products/${productId.value}',
				isDynamic: true,
				lineStart: 7
			})

			const asyncDataInner = calls.find(c => c.url === '/api/orders/list')
			expect(asyncDataInner).toMatchObject({ callee: '$fetch', method: 'POST', lineStart: 8 })

			const concatFetch = calls.find(c => c.callee === 'fetch' && c.url.startsWith('/api/reports/'))
			expect(concatFetch).toMatchObject({
				url: '/api/reports/${id}',
				isDynamic: true,
				callerName: 'loadReport',
				lineStart: 10
			})

			const winFetch = calls.find(c => c.url === '/api/audit')
			expect(winFetch).toMatchObject({ callee: 'fetch', method: 'DELETE', callerName: 'loadReport', lineStart: 11 })

			const axiosPost = calls.find(c => c.callee === 'axios' && c.url === '/api/reports')
			expect(axiosPost).toMatchObject({ method: 'POST', callerName: 'loadReport', lineStart: 12 })

			const axiosConfig = calls.find(c => c.callee === 'axios' && c.url === '/api/reports/summary')
			expect(axiosConfig).toMatchObject({ method: 'PATCH', callerName: 'loadReport', lineStart: 13 })
		})
	})

	describe('2. Server route contract extraction', () => {
		it('extracts query params, readBody<T>, Zod schemas, return types, and HTTP status codes from Nuxt routes', () => {
			const code = [
				'import { z } from \'zod\'',
				'const CreateOrderSchema = z.object({ customerId: z.string(), total: z.number() })',
				'export default defineEventHandler(async (event): Promise<OrderResult> => {',
				'  const { status, page } = getQuery<OrderQuery>(event)',
				'  const body = await readBody<CreateOrderInput>(event)',
				'  const parsed = CreateOrderSchema.safeParse(body)',
				'  if (!parsed.success) {',
				'    throw createError({ statusCode: 400, statusMessage: \'Invalid payload\' })',
				'  }',
				'  if (!status) {',
				'    throw createError({ statusCode: 404, statusMessage: \'Missing status\' })',
				'  }',
				'  setResponseStatus(event, 201)',
				'  return { id: \'ord_1\', page } as OrderResult',
				'})'
			].join('\n')

			const routes = analyzeServerRoutes('server/api/orders/[orgId].post.ts', code)
			expect(routes).toHaveLength(1)
			expect(routes[0].path).toBe('/api/orders/:orgId')
			expect(routes[0].method).toBe('POST')
			expect(routes[0].framework).toBe('nuxt')
			expect(routes[0].contract).toEqual({
				bodyType: 'CreateOrderInput',
				bodyFields: ['customerId', 'total'],
				queryType: 'OrderQuery',
				queryParams: ['page', 'status'],
				pathParams: ['orgId'],
				zodSchemas: ['CreateOrderSchema'],
				responseType: 'OrderResult',
				statusCodes: [201, 400, 404]
			})
		})
	})

	describe('3. Non-Nuxt framework route indexing (Hono, Express, Fastify)', () => {
		it('extracts Hono routes with basePath, zValidator schemas, HTTPException status codes, and return types', () => {
			const honoCode = [
				'import { Hono } from \'hono\'',
				'import { zValidator } from \'@hono/zod-validator\'',
				'import { HTTPException } from \'hono/http-exception\'',
				'const api = new Hono().basePath(\'/api/v1\')',
				'api.get(\'/users\', (c) => {',
				'  const role = c.req.query(\'role\')',
				'  return c.json<UserDto[]>([])',
				'})',
				'api.post(\'/users\', zValidator(\'json\', CreateUserSchema), async (c) => {',
				'  const payload = await c.req.json<CreateUserDto>()',
				'  if (!payload) throw new HTTPException(422)',
				'  return c.json<UserDto>({ id: 1 }, 201)',
				'})',
				'api.on([\'PUT\', \'PATCH\'], \'/users/:id\', (c) => c.text(\'ok\'))'
			].join('\n')

			const routes = analyzeServerRoutes('src/routes/users.ts', honoCode)
			expect(routes.map(r => `${r.method}:${r.path}`)).toEqual([
				'GET:/api/v1/users',
				'POST:/api/v1/users',
				'PUT:/api/v1/users/:id',
				'PATCH:/api/v1/users/:id'
			])
			expect(routes[0].framework).toBe('hono')
			expect(routes[0].contract?.queryParams).toEqual(['role'])
			expect(routes[0].contract?.responseType).toBe('UserDto[]')
			expect(routes[1].contract?.zodSchemas).toEqual(['CreateUserSchema'])
			expect(routes[1].contract?.statusCodes).toEqual([201, 422])
		})

		it('extracts Express router and chained route() handlers with contracts', () => {
			const expressCode = [
				'import express from \'express\'',
				'const router = express.Router()',
				'async function deleteOrder(req: Request, res: Response): Promise<void> {',
				'  if (!req.params.id) return res.status(400).json({ error: \'missing\' })',
				'  res.sendStatus(204)',
				'}',
				'router.get(\'/api/orders\', async (req, res) => {',
				'  const { status } = req.query',
				'  if (!status) return res.status(403).json({})',
				'  return res.json([])',
				'})',
				'router.route(\'/api/orders/:id\').get(getOrder).delete(deleteOrder)'
			].join('\n')

			const routes = analyzeServerRoutes('src/express/orders.ts', expressCode)
			expect(routes.map(r => `${r.method}:${r.path}`)).toEqual([
				'GET:/api/orders',
				'GET:/api/orders/:id',
				'DELETE:/api/orders/:id'
			])
			const getList = routes.find(r => r.path === '/api/orders' && r.method === 'GET')
			expect(getList?.framework).toBe('express')
			expect(getList?.contract?.queryParams).toEqual(['status'])
			expect(getList?.contract?.statusCodes).toEqual([403])

			const delRoute = routes.find(r => r.path === '/api/orders/:id' && r.method === 'DELETE')
			expect(delRoute?.contract?.pathParams).toEqual(['id'])
			expect(delRoute?.contract?.statusCodes).toEqual([204, 400])
		})

		it('extracts Fastify typed routes and fastify.route() objects without false positives on client axios calls', () => {
			const fastifyCode = [
				'import Fastify from \'fastify\'',
				'const fastify = Fastify()',
				'fastify.post<{ Body: CreateInvoiceBody; Querystring: InvoiceQuery; Reply: InvoiceReply }>(\'/api/invoices\', async (request, reply) => {',
				'  if (!request.body) return reply.code(400).send()',
				'  return reply.code(201).send({ id: \'inv_1\' })',
				'})',
				'fastify.route({ method: \'GET\', url: \'/api/invoices/:id\', handler: async (req, reply) => reply.send({}) })'
			].join('\n')

			const routes = analyzeServerRoutes('src/fastify/invoices.ts', fastifyCode)
			expect(routes.map(r => `${r.method}:${r.path}`)).toEqual([
				'POST:/api/invoices',
				'GET:/api/invoices/:id'
			])
			const postRoute = routes.find(r => r.method === 'POST')
			expect(postRoute?.framework).toBe('fastify')
			expect(postRoute?.contract?.bodyType).toBe('CreateInvoiceBody')
			expect(postRoute?.contract?.queryType).toBe('InvoiceQuery')
			expect(postRoute?.contract?.responseType).toBe('InvoiceReply')
			expect(postRoute?.contract?.statusCodes).toEqual([201, 400])

			const clientOnly = [
				'import axios from \'axios\'',
				'export async function fetchInvoices() {',
				'  return axios.get(\'/api/invoices\')',
				'}'
			].join('\n')
			expect(analyzeServerRoutes('composables/useInvoices.ts', clientOnly)).toEqual([])
		})
	})

	describe('4. End-to-end katlux_inspect_project slice & incremental sync', () => {
		it('reports all client callers, request/response contracts, and linked database tables when slicing a server API route', async () => {
			writeFileSync(
				join(fixtureDir, 'package.json'),
				JSON.stringify({ name: 'http-slice-fixture', dependencies: { nuxt: '^3.17.0', vue: '^3.5.0' } })
			)
			mkdirSync(join(fixtureDir, 'database'), { recursive: true })
			mkdirSync(join(fixtureDir, 'server/api/orders'), { recursive: true })
			mkdirSync(join(fixtureDir, 'pages'), { recursive: true })
			mkdirSync(join(fixtureDir, 'components'), { recursive: true })
			mkdirSync(join(fixtureDir, 'composables'), { recursive: true })
			mkdirSync(join(fixtureDir, 'src/routes'), { recursive: true })

			writeFileSync(
				join(fixtureDir, 'database/schema.sql'),
				'CREATE TABLE orders (id SERIAL PRIMARY KEY, total NUMERIC NOT NULL);\nCREATE TABLE invoices (id SERIAL PRIMARY KEY, amount NUMERIC NOT NULL);\n'
			)

			writeFileSync(
				join(fixtureDir, 'server/api/orders/list.post.ts'),
				[
					'import { z } from \'zod\'',
					'const ListOrdersSchema = z.object({ status: z.string() })',
					'export default defineEventHandler(async (event): Promise<OrderListDto> => {',
					'  const { page } = getQuery<PaginationQuery>(event)',
					'  const body = await readBody<ListOrdersBody>(event)',
					'  ListOrdersSchema.parse(body)',
					'  if (!page) throw createError({ statusCode: 400 })',
					'  return await sql`SELECT id, total FROM orders`',
					'})'
				].join('\n')
			)

			writeFileSync(
				join(fixtureDir, 'server/api/orders/list.get.ts'),
				'export default defineEventHandler(async () => sql`SELECT id FROM orders`)'
			)

			writeFileSync(
				join(fixtureDir, 'composables/useOrders.ts'),
				[
					'export async function fetchOrdersPost() {',
					'  return await $fetch(\'/api/orders/list\', { method: \'POST\', body: { status: \'open\' } })',
					'}'
				].join('\n')
			)

			writeFileSync(
				join(fixtureDir, 'composables/useOrdersGet.ts'),
				[
					'export function useOrdersList() {',
					'  return useFetch(\'/api/orders/list\')',
					'}'
				].join('\n')
			)

			writeFileSync(
				join(fixtureDir, 'pages/orders.vue'),
				[
					'<template><div>Orders</div></template>',
					'<script setup lang="ts">',
					'async function submitFilter() {',
					'  await fetch(\'/api/orders/list\', { method: \'POST\' })',
					'}',
					'await useAsyncData(\'orders\', () => axios.post(\'/api/orders/list\', {}))',
					'</script>'
				].join('\n')
			)

			writeFileSync(
				join(fixtureDir, 'components/OrderRefreshButton.vue'),
				[
					'<template><button @click="$fetch(\'/api/orders/list\', { method: \'POST\' })">Refresh</button></template>',
					'<script setup lang="ts"></script>'
				].join('\n')
			)

			writeFileSync(
				join(fixtureDir, 'src/routes/invoices.ts'),
				[
					'import Fastify from \'fastify\'',
					'const app = Fastify()',
					'app.post<{ Body: CreateInvoiceDto; Reply: InvoiceDto }>(\'/api/invoices\', async (req, reply) => {',
					'  if (!req.body) return reply.code(400).send()',
					'  return await sql`INSERT INTO invoices (amount) VALUES (10)`',
					'})'
				].join('\n')
			)

			writeFileSync(
				join(fixtureDir, 'composables/useInvoices.ts'),
				[
					'export async function createInvoice() {',
					'  return axios.post(\'/api/invoices\', { amount: 10 })',
					'}'
				].join('\n')
			)

			const postSlice = await handleInspectProject({
				scope: 'slice',
				target: 'server/api/orders/list.post.ts',
				cwd: fixtureDir
			})
			const postText = postSlice.content[0].text

			expect(postText).toContain('Server API Routes:')
			expect(postText).toContain('server/api/orders/list.post.ts -> POST /api/orders/list')
			expect(postText).toContain('composables/useOrders.ts#fetchOrdersPost [L2-L2]')
			expect(postText).toContain('pages/orders.vue#submitFilter [L4-L4]')
			expect(postText).toContain('pages/orders.vue [L6-L6]')
			expect(postText).toContain('components/OrderRefreshButton.vue [L1-L1]')
			// Default GET useFetch('/api/orders/list') targets list.get.ts, not list.post.ts
			expect(postText).toContain('contract: body: ListOrdersBody | query: PaginationQuery { page } | schemas: ListOrdersSchema | response: OrderListDto | status: 400')
			expect(postText).toContain('tables: orders')
			expect(postText).toContain('database/schema.sql (sql) -> table orders')

			const jsonSlice = await handleInspectProject({
				scope: 'slice',
				target: '/api/orders/list',
				format: 'json',
				cwd: fixtureDir
			})
			const jsonData = JSON.parse(jsonSlice.content[0].text)
			const postRouteJson = jsonData.routes.find((r: any) => r.route.method === 'POST')
			const getRouteJson = jsonData.routes.find((r: any) => r.route.method === 'GET')
			expect(postRouteJson).toBeDefined()
			expect(postRouteJson.tables).toEqual(['orders'])
			expect(postRouteJson.route.contract.bodyType).toBe('ListOrdersBody')
			expect(postRouteJson.usedBy).toContain('composables/useOrders.ts#fetchOrdersPost [L2-L2]')
			expect(postRouteJson.usedBy).not.toContain('composables/useOrdersGet.ts#useOrdersList [L2-L2]')
			expect(getRouteJson?.usedBy).toContain('composables/useOrdersGet.ts#useOrdersList [L2-L2]')

			// Non-Nuxt Fastify route slice
			const invoiceSlice = await handleInspectProject({
				scope: 'slice',
				target: '/api/invoices',
				cwd: fixtureDir
			})
			const invoiceText = invoiceSlice.content[0].text
			expect(invoiceText).toContain('src/routes/invoices.ts [L3-L6] -> POST /api/invoices (fastify)')
			expect(invoiceText).toContain('composables/useInvoices.ts#createInvoice [L2-L2]')
			expect(invoiceText).toContain('contract: body: CreateInvoiceDto | response: InvoiceDto | status: 400')
			expect(invoiceText).toContain('tables: invoices')

			// Incremental warm sync when a client caller is removed
			writeFileSync(
				join(fixtureDir, 'composables/useInvoices.ts'),
				'export async function createInvoice() { return null }\n'
			)
			const updatedInvoiceSlice = await handleInspectProject({
				scope: 'slice',
				target: '/api/invoices',
				cwd: fixtureDir
			})
			expect(updatedInvoiceSlice.content[0].text).not.toContain('composables/useInvoices.ts#createInvoice')
		})
	})
})
