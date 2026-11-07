import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {
	handleInspectProject,
	handleBatch,
	clearWorkspaceIndexCache,
	createServer,
	truncateAtLineBoundary,
	MAX_TEXT_CHARS
} from '../src/index.js'

describe('katlux_inspect_project (TASK-057-3)', () => {
	let fixtureDir: string

	beforeEach(() => {
		fixtureDir = mkdtempSync(join(tmpdir(), 'katlux-inspect-fixture-'))

		// 1. package.json
		writeFileSync(
			join(fixtureDir, 'package.json'),
			JSON.stringify({
				name: 'fixture-app',
				dependencies: {
					vue: '^3.5.0',
					nuxt: '^3.15.0',
					'@katlux/toolkit': '^0.1.0-alpha.24',
					'@katlux/providers': '^0.1.0-alpha.24'
				}
			})
		)
		writeFileSync(join(fixtureDir, 'nuxt.config.ts'), 'export default {}')

		// 2. Server routes
		mkdirSync(join(fixtureDir, 'server/api/orders'), { recursive: true })
		mkdirSync(join(fixtureDir, 'server/api/users'), { recursive: true })
		mkdirSync(join(fixtureDir, 'server/routes/catchall'), { recursive: true })

		writeFileSync(
			join(fixtureDir, 'server/api/orders/list.post.ts'),
			'export default defineEventHandler(() => ({ orders: [] }))'
		)
		writeFileSync(
			join(fixtureDir, 'server/api/users/[id].get.ts'),
			'export default defineEventHandler((event) => ({ id: event.context.params?.id }))'
		)
		writeFileSync(
			join(fixtureDir, 'server/routes/catchall/[...slug].ts'),
			'export default defineEventHandler(() => ({ catchall: true }))'
		)

		// 3. Composables & Providers
		mkdirSync(join(fixtureDir, 'composables'), { recursive: true })
		writeFileSync(
			join(fixtureDir, 'composables/useOrders.ts'),
			`import { CAPIFlatServerDataProvider } from '@katlux/providers'

export const ordersProvider = new CAPIFlatServerDataProvider({
  pageSize: 25,
  idKey: 'orderId',
  encryption: { key: 'MY_VERY_SECRET_KEY_NEVER_REVEAL' }
})
ordersProvider.setAPIUrl('/api/orders/list')
`
		)

		writeFileSync(
			join(fixtureDir, 'composables/useDynamic.ts'),
			`import { CAPIFlatServerDataProvider } from '@katlux/providers'

export const dynProvider = new CAPIFlatServerDataProvider({ pageSize: 10 })
const entity = 'orders'
dynProvider.setAPIUrl(\`/api/\${entity}\`)
`
		)

		// 4. Custom Component
		mkdirSync(join(fixtureDir, 'components'), { recursive: true })
		writeFileSync(
			join(fixtureDir, 'components/UserCard.vue'),
			`<template lang="pug">
.user-card
  p User Info
</template>
`
		)

		// 5. Pages with Pug & HTML, unknown prop typo, deprecated components, styles & tokens
		mkdirSync(join(fixtureDir, 'pages'), { recursive: true })
		writeFileSync(
			join(fixtureDir, 'pages/orders.vue'),
			`<template lang="pug">
.orders-page
  k-datatable(:dataProvider="ordersProvider" pagesize="25" :legacySort="true")
    template(#cell-status)
      span Status Cell
  LazyKButton(type="primary" @click="handleClick") Submit
  KModal(v-model="isOpen")
    UserCard
</template>

<script setup lang="ts">
import { ordersProvider } from '~/composables/useOrders'
const isOpen = ref(false)
</script>

<style scoped lang="scss">
.orders-page {
  --k-button-bg: var(--primary-500);
}
.order-card {
  color: red;
}
</style>
`
		)

		writeFileSync(
			join(fixtureDir, 'pages/htmlView.vue'),
			`<template>
  <div class="html-page">
    <KDatatable :dataProvider="htmlOrdersProvider" />
    <KOldTable />
  </div>
</template>

<script setup lang="ts">
import { CAPIFlatServerDataProvider } from '@katlux/providers'
const htmlOrdersProvider = new CAPIFlatServerDataProvider({ pageSize: 50 })
htmlOrdersProvider.setAPIUrl('/api/users/123')
</script>
`
		)

		// 6. Linked TODO task
		mkdirSync(join(fixtureDir, 'todo/tasks'), { recursive: true })
		writeFileSync(
			join(fixtureDir, 'todo/tasks/TASK-099-orders-refactor.md'),
			`# TASK-099 Orders Refactor
Refactors pages/orders.vue and composables/useOrders.ts
`
		)
	})

	afterEach(() => {
		clearWorkspaceIndexCache()
		if (existsSync(fixtureDir)) {
			rmSync(fixtureDir, { recursive: true, force: true })
		}
	})

	describe('Tool Registration & batch support', () => {
		it('registers katlux_inspect_project in MCP server list', async () => {
			const server = createServer()
			const handler = (server as any)._requestHandlers.get('tools/list')
			const res = await handler({ method: 'tools/list' })
			const inspectTool = res.tools.find((t: any) => t.name === 'katlux_inspect_project')
			expect(inspectTool).toBeDefined()
			expect(inspectTool.description).toContain('Project introspection')
			expect(inspectTool.inputSchema.properties.scope.enum).toEqual([
				'overview',
				'stats',
				'components',
				'providers',
				'presets',
				'types',
				'sql',
				'slice'
			])
		})

		it('executes inside katlux_batch round-trip', async () => {
			const batchRes = await handleBatch({
				calls: [
					{
						tool: 'katlux_inspect_project',
						args: { scope: 'overview', cwd: fixtureDir }
					}
				]
			})

			expect(batchRes.isError).toBeFalsy()
			const parsed = JSON.parse(batchRes.content[0].text)
			expect(parsed.successful).toBe(1)
			expect(parsed.failed).toBe(0)
			expect(parsed.results[0].status).toBe('success')
			expect(parsed.results[0].data).toContain('[overview]')
		})
	})

	describe('scope: overview', () => {
		it('returns compact overview of framework, packages, counts and index RAM', async () => {
			const res = await handleInspectProject({
				scope: 'overview',
				cwd: fixtureDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('[overview] Project:')
			expect(text).toContain('nuxt@^3.15.0')
			expect(text).toContain('vue@^3.5.0')
			expect(text).toContain('@katlux/toolkit@^0.1.0-alpha.24')
			expect(text).toContain('2 pages')
			expect(text).toContain('1 custom components')
			expect(text).toContain('3 providers')
			expect(text).toContain('3 server routes')
			expect(text).toContain('KDatatable')
			expect(text).toContain('Index:')
			expect(text).toContain('Hint: Use scope:\'slice\'')
		})

		it('supports format: json for overview', async () => {
			const res = await handleInspectProject({
				scope: 'overview',
				format: 'json',
				cwd: fixtureDir
			})

			expect(res.isError).toBeFalsy()
			const json = JSON.parse(res.content[0].text)
			expect(json.counts.pages).toBe(2)
			expect(json.counts.customComponents).toBe(1)
			expect(json.counts.providers).toBe(3)
			expect(json.frameworks.nuxt).toBe('^3.15.0')
		})
	})

	describe('scope: stats', () => {
		it('returns full memory and timing diagnostics report', async () => {
			const res = await handleInspectProject({
				scope: 'stats',
				cwd: fixtureDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('[stats] Workspace Index Diagnostics')
			expect(text).toContain('1. Performance & Timing:')
			expect(text).toContain('2. Memory (RAM) Usage:')
			expect(text).toContain('Layer 1 Files:')
			expect(text).toContain('Layer 2 Graph:')
			expect(text).toContain('3. Files Analyzed Breakdown')
			expect(text).toContain('4. Bidirectional Graph & Entities:')
			expect(text).toContain('Graph Nodes:')
			expect(text).toContain('Cross-stack Edges:')
		})
	})

	describe('scope: components (Pug, HTML, Normalization & Typo Diagnostics)', () => {
		it('parses Pug and HTML templates, normalizes kebab-case and Lazy components', async () => {
			const res = await handleInspectProject({
				scope: 'components',
				cwd: fixtureDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('[components] pages/orders.vue')
			// k-datatable normalized to KDatatable
			expect(text).toContain('<KDatatable>')
			// LazyKButton normalized to KButton
			expect(text).toContain('<KButton>')
			// UserCard custom component
			expect(text).toContain('<UserCard>')
			// slots extracted
			expect(text).toContain('#cell-status')
			// dataProvider binding
			expect(text).toContain('[boundTo: ordersProvider]')
		})

		it('flags unknown prop typos and deprecated components/props', async () => {
			const res = await handleInspectProject({
				scope: 'components',
				target: 'orders.vue',
				cwd: fixtureDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			// pagesize typo flagged
			expect(text).toContain('unknownProp: pagesize → did you mean pageSize?')
			// legacySort deprecated prop flagged
			expect(text).toContain('deprecated: Prop "legacySort" on <KDatatable> is deprecated')
		})

		it('detects deprecated Katlux components like KOldTable in HTML view', async () => {
			const res = await handleInspectProject({
				scope: 'components',
				target: 'htmlView.vue',
				cwd: fixtureDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('[components] pages/htmlView.vue')
			expect(text).toContain('deprecated: Component "KOldTable" is deprecated — use "KDatatable" instead')
		})
	})

	describe('scope: providers & API route linking (100% Precision on Static Links)', () => {
		it('links provider with static string URL to exact server route (resolved)', async () => {
			const res = await handleInspectProject({
				scope: 'providers',
				target: 'ordersProvider',
				cwd: fixtureDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('[providers] composables/useOrders.ts')
			expect(text).toContain('ordersProvider = CAPIFlatServerDataProvider')
			// apiUrl resolved with route path and line numbers
			expect(text).toContain(
				"apiUrl resolved '/api/orders/list' -> server/api/orders/list.post.ts L1-L1"
			)
		})

		it('links parameterized route correctly (resolved)', async () => {
			const res = await handleInspectProject({
				scope: 'providers',
				target: 'htmlOrdersProvider',
				cwd: fixtureDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain("apiUrl resolved '/api/users/123' -> server/api/users/[id].get.ts")
		})

		it('marks template-literal dynamic URL as dynamic with candidates', async () => {
			const res = await handleInspectProject({
				scope: 'providers',
				target: 'dynProvider',
				cwd: fixtureDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('apiUrl dynamic')
			expect(text).toContain('candidates: server/api/orders/list.post.ts')
		})

		it('STRICT SECURITY: Redacts encryption keys and passphrases in provider options', async () => {
			const res = await handleInspectProject({
				scope: 'providers',
				target: 'ordersProvider',
				cwd: fixtureDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).not.toContain('MY_VERY_SECRET_KEY_NEVER_REVEAL')
			expect(text).toContain('<redacted>')
		})
	})

	describe('scope: slice (Bidirectional Cross-Stack Traversal)', () => {
		it('fails if target is missing', async () => {
			const res = await handleInspectProject({
				scope: 'slice',
				cwd: fixtureDir
			})

			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('requires a non-empty "target" argument')
		})

		it('traverses top-down: Page -> Components -> Providers -> API Route -> Tasks', async () => {
			const res = await handleInspectProject({
				scope: 'slice',
				target: 'orders',
				cwd: fixtureDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('[slice] Target: "orders"')
			// UI components in orders.vue
			expect(text).toContain('<KDatatable>')
			expect(text).toContain('<KButton>')
			// Provider
			expect(text).toContain('ordersProvider = CAPIFlatServerDataProvider')
			// Linked API route
			expect(text).toContain('server/api/orders/list.post.ts -> POST /api/orders/list')
			// Linked task
			expect(text).toContain('TASK-099-orders-refactor.md')
		})

		it('traverses bottom-up: from API Route to Providers and Pages that use it', async () => {
			const res = await handleInspectProject({
				scope: 'slice',
				target: 'list.post.ts',
				cwd: fixtureDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('server/api/orders/list.post.ts')
			expect(text).toContain('ordersProvider')
			expect(text).toContain('pages/orders.vue')
		})

		it('supports includeCode: true with source line numbers and redacting secrets', async () => {
			const res = await handleInspectProject({
				scope: 'slice',
				target: 'orders',
				includeCode: true,
				cwd: fixtureDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('```vue')
			expect(text).toContain('```ts')
			expect(text).not.toContain('MY_VERY_SECRET_KEY_NEVER_REVEAL')
		})
	})

	describe('Deterministic Output & Token Cap', () => {
		it('produces byte-identical output across two consecutive runs on unchanged fixture', async () => {
			const comp1 = await handleInspectProject({ scope: 'components', cwd: fixtureDir })
			const comp2 = await handleInspectProject({ scope: 'components', cwd: fixtureDir })
			expect(comp1.content[0].text).toBe(comp2.content[0].text)

			const prov1 = await handleInspectProject({ scope: 'providers', cwd: fixtureDir })
			const prov2 = await handleInspectProject({ scope: 'providers', cwd: fixtureDir })
			expect(prov1.content[0].text).toBe(prov2.content[0].text)

			const slice1 = await handleInspectProject({ scope: 'slice', target: 'orders', cwd: fixtureDir })
			const slice2 = await handleInspectProject({ scope: 'slice', target: 'orders', cwd: fixtureDir })
			expect(slice1.content[0].text).toBe(slice2.content[0].text)
		})

		it('truncates results and shows narrowing suggestion when limit is exceeded', async () => {
			const res = await handleInspectProject({
				scope: 'components',
				limit: 1,
				cwd: fixtureDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('more (truncated) — narrow with target:')
		})
	})

	describe('Inspecting KatluxShowcase monorepo workspace itself', () => {
		it('successfully introspects KatluxShowcase root without errors', async () => {
			const res = await handleInspectProject({
				scope: 'overview',
				cwd: process.cwd()
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('[overview]')
			expect(text).toContain('KatluxShowcase')
		})

		it('introspects datatable page in apps/showcase via slice', async () => {
			const res = await handleInspectProject({
				scope: 'slice',
				target: 'exampleDataList',
				cwd: process.cwd()
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('[slice]')
			expect(text).toContain('exampleDataList')
		})

		it('parses multi-line Pug attributes, quoted parentheses, and skips pre. block text in datatable.vue', async () => {
			const res = await handleInspectProject({
				scope: 'components',
				target: 'apps/showcase/pages/components/datatable.vue',
				cwd: process.cwd()
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			// Multi-line KDatatable on L17-L23 has its :dataProvider prop extracted
			expect(text).toContain('L17-L23 <KDatatable> props: { :dataProvider="clientSideDataProvider"')
			// Quoted parentheses in ShowcaseViewer title are intact
			expect(text).toContain('title="Datatable with Progressive Batch Ingestion (batchSize: 50)"')
			// Vue directives like v-for / v-model are never emitted as components
			expect(text).not.toContain('<VFor>')
			expect(text).not.toContain('<VModel>')
		})
	})

	describe('TASK-059: Smart Section-Balanced Truncation, Line-Safety & Pagination (offset)', () => {
		describe('truncateAtLineBoundary helper', () => {
			it('returns original string if length is within maxChars', () => {
				const input = 'line 1\nline 2\nline 3'
				expect(truncateAtLineBoundary(input, 100)).toBe(input)
			})

			it('truncates at previous newline without splitting words or lines in half', () => {
				const input = 'First line of text\nSecond line of text\nThird line of text'
				// Max chars at index 30 is in the middle of 'Second line of text'
				const truncated = truncateAtLineBoundary(input, 30, 'narrow with target')
				expect(truncated).toContain('First line of text')
				expect(truncated).not.toContain('Second line of text')
				expect(truncated).not.toContain('Third line of text')
				expect(truncated).toContain('… (truncated at ~800 tokens cap) — narrow with target')
			})

			it('safely closes unclosed markdown code blocks (```)', () => {
				const input = 'Title\n```ts\nconst a = 1\nconst b = 2\nconst c = 3\n```\nEnd'
				// Truncate right in the middle of the ts code block (e.g. at ~25 chars)
				const truncated = truncateAtLineBoundary(input, 28, 'narrow target')
				// Should have an even number of ``` so the markdown block is closed
				const codeFences = truncated.match(/```/g)
				expect(codeFences).toBeDefined()
				expect(codeFences!.length % 2).toBe(0)
				expect(truncated).toContain('```ts\nconst a = 1\n```')
				expect(truncated).toContain('… (truncated at ~800 tokens cap) — narrow target')
			})
		})

		describe('offset pagination across scopes', () => {
			it('paginates components scope with offset and limit and reports range', async () => {
				// Page 1 (offset: 0, limit: 1)
				const page1 = await handleInspectProject({
					scope: 'components',
					cwd: fixtureDir,
					limit: 1,
					offset: 0
				})
				expect(page1.isError).toBeFalsy()
				expect(page1.content[0].text).toContain('(showing 1–1 of 2)')
				expect(page1.content[0].text).toContain('pages/htmlView.vue')
				expect(page1.content[0].text).toContain('pass offset=1')

				// Page 2 (offset: 1, limit: 1)
				const page2 = await handleInspectProject({
					scope: 'components',
					cwd: fixtureDir,
					limit: 1,
					offset: 1
				})
				expect(page2.isError).toBeFalsy()
				expect(page2.content[0].text).toContain('(showing 2–2 of 2)')
				expect(page2.content[0].text).toContain('pages/orders.vue')
				expect(page2.content[0].text).not.toContain('pages/htmlView.vue')

				// JSON format verification
				const jsonRes = await handleInspectProject({
					scope: 'components',
					cwd: fixtureDir,
					limit: 1,
					offset: 1,
					format: 'json'
				})
				const parsed = JSON.parse(jsonRes.content[0].text)
				expect(parsed.total).toBe(2)
				expect(parsed.offset).toBe(1)
				expect(parsed.limit).toBe(1)
				expect(parsed.components.length).toBe(1)
				expect(parsed.components[0].filePath).toBe('pages/orders.vue')
			})

			it('paginates providers scope with offset and limit', async () => {
				const page2 = await handleInspectProject({
					scope: 'providers',
					cwd: fixtureDir,
					limit: 1,
					offset: 1
				})
				expect(page2.isError).toBeFalsy()
				expect(page2.content[0].text).toContain('(showing 2–2 of 3)')

				const jsonRes = await handleInspectProject({
					scope: 'providers',
					cwd: fixtureDir,
					limit: 1,
					offset: 1,
					format: 'json'
				})
				const parsed = JSON.parse(jsonRes.content[0].text)
				expect(parsed.total).toBe(3)
				expect(parsed.offset).toBe(1)
				expect(parsed.providers.length).toBe(1)
			})
		})

		describe('section-balanced slice truncation (all architectural layers preserved)', () => {
			it('preserves all matched architectural layer headers in cross-stack slice', async () => {
				const consumerAppDir = join(__dirname, 'fixtures/consumer-nuxt-app')
				const res = await handleInspectProject({
					scope: 'slice',
					target: 'orders',
					cwd: consumerAppDir
				})

				expect(res.isError).toBeFalsy()
				const text = res.content[0].text

				// Guaranteed skeleton preservation for all matched layers:
				expect(text).toContain('Components & UI Tree:')
				expect(text).toContain('Data Providers:')
				expect(text).toContain('Server API Routes:')
				expect(text).toContain('Types & Interfaces:')
				expect(text).toContain('Database Schemas & Models:')
				expect(text).toContain('orders.vue')
				expect(text).toContain('ordersProvider')
				expect(text).toContain('/api/orders/list')
				expect(text).toContain('tax_id')

				// Text budget bounded
				expect(text.length).toBeLessThanOrEqual(4000)
			})

			it('retains layer visibility and closes code blocks cleanly when includeCode: true', async () => {
				const consumerAppDir = join(__dirname, 'fixtures/consumer-nuxt-app')
				const res = await handleInspectProject({
					scope: 'slice',
					target: 'orders',
					includeCode: true,
					cwd: consumerAppDir
				})

				expect(res.isError).toBeFalsy()
				const text = res.content[0].text

				// All layers present
				expect(text).toContain('Components & UI Tree:')
				expect(text).toContain('Data Providers:')
				expect(text).toContain('Server API Routes:')
				expect(text).toContain('Database Schemas & Models:')

				// Code snippets included with line numbers
				expect(text).toContain('```vue')

				// No unclosed code fence
				const fences = text.match(/```/g)
				if (fences) {
					expect(fences.length % 2).toBe(0)
				}
			})
		})
	})
})
