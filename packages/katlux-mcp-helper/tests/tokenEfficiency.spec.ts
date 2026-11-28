import { describe, it, expect, beforeEach } from 'vitest'
import { resolve, join } from 'node:path'
import { readFileSync, existsSync } from 'node:fs'
import {
	handleInspectProject as handleCoreInspectProject,
	clearWorkspaceIndexCache,
	type IInspectProjectArgs
} from '@katlux/mcp-core'
import { katluxEnricher } from '../src/index.js'

const handleInspectProject = (args: IInspectProjectArgs) =>
	handleCoreInspectProject(args, { enrichers: [katluxEnricher] })

function estimateTokens(input: string | number = 0): number {
	if (!input) return 0
	const chars = typeof input === 'number' ? input : (input.length || 0)
	return Math.ceil(chars / 3.75)
}

describe('Token Efficiency Benchmark Suite (TASK-057-2)', () => {
	const fixtureDir = resolve(__dirname, '../../katlux-mcp-core/tests/fixtures/consumer-nuxt-app')
	const showcaseRoot = resolve(__dirname, '../../..')

	beforeEach(() => {
		clearWorkspaceIndexCache()
	})

	describe('Indexing Performance & Speed Budgets', () => {
		it('completes cold indexing in < 3000ms and warm query in < 50ms', async () => {
			const coldStart = performance.now()
			const coldRes = await handleInspectProject({ cwd: fixtureDir, scope: 'overview' })
			const coldDuration = performance.now() - coldStart

			expect(coldRes.content[0].text).toContain('[overview] Project: consumer-nuxt-app')
			expect(coldDuration).toBeLessThan(3000)

			// Warm query
			const warmStart = performance.now()
			const warmRes = await handleInspectProject({ cwd: fixtureDir, scope: 'overview' })
			const warmDuration = performance.now() - warmStart

			expect(warmRes.content[0].text).toContain('[overview] Project: consumer-nuxt-app')
			expect(warmDuration).toBeLessThan(50)
		})
	})

	describe('Scenario S1: "Add a status filter to the orders table"', () => {
		it('achieves >= 70% token reduction over full file reads with 100% link precision', async () => {
			// Baseline: Full file reads required by a naive agent
			const ordersVueFull = readFileSync(join(fixtureDir, 'pages/orders.vue'), 'utf-8')
			const useOrdersFull = readFileSync(join(fixtureDir, 'composables/useOrders.ts'), 'utf-8')
			const typesOrderFull = readFileSync(join(fixtureDir, 'types/order.ts'), 'utf-8')
			const baselineTokens = estimateTokens(ordersVueFull + useOrdersFull + typesOrderFull)

			// Tool discovery
			const toolRes = await handleInspectProject({
				cwd: fixtureDir,
				scope: 'components',
				target: 'orders'
			})
			const toolText = toolRes.content[0].text

			// Target slice: agent now only reads the exact datatable template lines (lines 25 to 45 of orders.vue)
			const ordersVueSlice = ordersVueFull.split('\n').slice(25, 45).join('\n')
			const discoveredTokens = estimateTokens(toolText + ordersVueSlice)

			const reductionPct = ((baselineTokens - discoveredTokens) / baselineTokens) * 100
			expect(reductionPct).toBeGreaterThanOrEqual(70)

			// Ground-truth recall & precision
			expect(toolText).toContain('KDatatable')
			expect(toolText).toContain('KButton')
			expect(toolText).toContain('--k-button-bg')

			// Verify precision: every resolved link exists
			const resolvedMatches = toolText.matchAll(/resolved\s+['"]?([^'"\s]+)['"]?\s*->\s*([^\s]+)/g)
			for (const match of resolvedMatches) {
				const targetPath = match[2].split(':')[0]
				expect(existsSync(join(fixtureDir, targetPath))).toBe(true)
			}
		})
	})

	describe('Scenario S2: "Show customer tax ID as a new column in orders table (end-to-end)"', () => {
		it('achieves >= 70% token reduction across the full cross-stack chain', async () => {
			// Baseline: Reading full files across all architectural layers
			const ordersVueFull = readFileSync(join(fixtureDir, 'pages/orders.vue'), 'utf-8')
			const useOrdersFull = readFileSync(join(fixtureDir, 'composables/useOrders.ts'), 'utf-8')
			const apiOrdersFull = readFileSync(join(fixtureDir, 'server/api/orders/list.post.ts'), 'utf-8')
			const ddlOrdersFull = readFileSync(join(fixtureDir, 'database/migrations/001_orders.sql'), 'utf-8')
			const ormSchemaFull = readFileSync(join(fixtureDir, 'server/models/schema.ts'), 'utf-8')
			const typesOrderFull = readFileSync(join(fixtureDir, 'types/order.ts'), 'utf-8')

			const baselineTokens = estimateTokens(
				ordersVueFull + useOrdersFull + apiOrdersFull + ddlOrdersFull + ormSchemaFull + typesOrderFull
			)

			// Slice introspection returns the entire bidirectional architecture in one call
			const toolRes = await handleInspectProject({
				cwd: fixtureDir,
				scope: 'slice',
				target: 'orders'
			})
			const toolText = toolRes.content[0].text
			const payloadText = toolText.replace(/<\/?untrusted-workspace-content>\n?/g, '')
			const discoveredTokens = estimateTokens(payloadText)

			const reductionPct = ((baselineTokens - discoveredTokens) / baselineTokens) * 100
			expect(reductionPct).toBeGreaterThanOrEqual(70)

			// Precision & recall: all layers connected
			expect(toolText).toContain('orders.vue')
			expect(toolText).toContain('ordersProvider')
			expect(toolText).toContain('/api/orders/list')
			expect(toolText).toContain('tax_id')

			// Verify resolved links precision = 100%
			const resolvedMatches = toolText.matchAll(/resolved\s+['"]?([^'"\s]+)['"]?\s*->\s*([^\s]+)/g)
			for (const match of resolvedMatches) {
				const targetPath = match[2].split(':')[0]
				expect(existsSync(join(fixtureDir, targetPath))).toBe(true)
			}
		})
	})

	describe('Scenario S3: "Which API route and DB table/collection back the products tree?"', () => {
		it('achieves >= 70% token reduction and identifies the full route and collection chain', async () => {
			const productsVueFull = readFileSync(join(fixtureDir, 'pages/products.vue'), 'utf-8')
			const treeCompFull = readFileSync(join(fixtureDir, 'components/ProductTree.vue'), 'utf-8')
			const useProductsFull = readFileSync(join(fixtureDir, 'composables/useProducts.ts'), 'utf-8')
			const apiTreeFull = readFileSync(join(fixtureDir, 'server/api/products/tree.get.ts'), 'utf-8')
			const mongoModelFull = readFileSync(join(fixtureDir, 'server/models/productMongo.ts'), 'utf-8')
			const sqlDdlFull = readFileSync(join(fixtureDir, 'database/migrations/003_products.sql'), 'utf-8')
			const typesProductFull = readFileSync(join(fixtureDir, 'types/product.ts'), 'utf-8')

			const baselineTokens = estimateTokens(
				productsVueFull + treeCompFull + useProductsFull + apiTreeFull + mongoModelFull + sqlDdlFull + typesProductFull
			)

			const toolRes = await handleInspectProject({
				cwd: fixtureDir,
				scope: 'slice',
				target: 'products'
			})
			const toolText = toolRes.content[0].text
			const payloadText = toolText.replace(/<\/?untrusted-workspace-content>\n?/g, '')
			const discoveredTokens = estimateTokens(payloadText)

			const reductionPct = ((baselineTokens - discoveredTokens) / baselineTokens) * 100
			expect(reductionPct).toBeGreaterThanOrEqual(70)

			expect(toolText).toContain('productsTreeProvider')
			expect(toolText).toContain('/api/products/tree')
			expect(toolText).toContain('products')
		})
	})

	describe('Scenario S4: "Change the phone mask in the refund modal"', () => {
		it('achieves >= 70% token reduction and pinpoints component and mask input line range', async () => {
			const refundsVueFull = readFileSync(join(fixtureDir, 'pages/refunds.vue'), 'utf-8')
			const modalCompFull = readFileSync(join(fixtureDir, 'components/RefundModal.vue'), 'utf-8')
			const baselineTokens = estimateTokens(refundsVueFull + modalCompFull)

			const toolRes = await handleInspectProject({
				cwd: fixtureDir,
				scope: 'components',
				target: 'Refund'
			})
			const toolText = toolRes.content[0].text

			// Agent reads only targeted slice (lines 20-30 of RefundModal.vue containing the mask input)
			const slice = modalCompFull.split('\n').slice(20, 30).join('\n')
			const discoveredTokens = estimateTokens(toolText + slice)

			const reductionPct = ((baselineTokens - discoveredTokens) / baselineTokens) * 100
			expect(reductionPct).toBeGreaterThanOrEqual(70)

			expect(toolText).toContain('RefundModal.vue')
			expect(toolText).toContain('KMaskInput')
			expect(toolText).toContain('KModal')
		})
	})

	describe('Scenario S5: "Which preset overrides KButton and which tokens does it change?"', () => {
		it('achieves >= 70% token reduction and detects preset override and CSS tokens', async () => {
			const nuxtConfigFull = readFileSync(join(fixtureDir, 'nuxt.config.ts'), 'utf-8')
			const appConfigFull = readFileSync(join(fixtureDir, 'app.config.ts'), 'utf-8')
			const presetIndexFull = readFileSync(join(fixtureDir, 'presets/custom/index.ts'), 'utf-8')
			const presetConfigFull = readFileSync(join(fixtureDir, 'presets/custom/preset.config.ts'), 'utf-8')
			const tokensScssFull = readFileSync(join(fixtureDir, 'presets/custom/tokens.scss'), 'utf-8')
			const kButtonCompFull = readFileSync(join(fixtureDir, 'presets/custom/components/KButton.vue'), 'utf-8')
			const baselineTokens = estimateTokens(
				nuxtConfigFull + appConfigFull + presetIndexFull + presetConfigFull + tokensScssFull + kButtonCompFull
			)

			const toolRes = await handleInspectProject({
				cwd: fixtureDir,
				scope: 'presets',
				target: 'KButton'
			})
			const toolText = toolRes.content[0].text
			const payloadText = toolText.replace(/<\/?untrusted-workspace-content>\n?/g, '')
			const discoveredTokens = estimateTokens(payloadText)

			const reductionPct = ((baselineTokens - discoveredTokens) / baselineTokens) * 100
			expect(reductionPct).toBeGreaterThanOrEqual(70)

			expect(toolText).toContain('custom')
			expect(toolText).toContain('KButton.vue')
			expect(toolText).toContain('--k-button-bg')
		})
	})

	describe('Scenario S6: KatluxShowcase Dogfooding Slice', { timeout: 30000 }, () => {
		it('achieves >= 70% token reduction inspecting the live datatable slice in KatluxShowcase', async () => {
			const datatablePagePath = join(showcaseRoot, 'apps/showcase/pages/components/datatable.vue')
			const exampleApiPath = join(showcaseRoot, 'apps/showcase/server/api/encryptedDataList.get.ts')

			expect(existsSync(datatablePagePath)).toBe(true)
			expect(existsSync(exampleApiPath)).toBe(true)

			const datatablePageFull = readFileSync(datatablePagePath, 'utf-8')
			const exampleApiFull = readFileSync(exampleApiPath, 'utf-8')
			const baselineTokens = estimateTokens(datatablePageFull + exampleApiFull)

			const toolRes = await handleInspectProject({
				cwd: showcaseRoot,
				scope: 'slice',
				target: 'apps/showcase/pages/components/datatable.vue'
			})
			const toolText = toolRes.content[0].text
			const payloadText = toolText.replace(/<\/?untrusted-workspace-content>\n?/g, '')
			const discoveredTokens = estimateTokens(payloadText)

			const reductionPct = ((baselineTokens - discoveredTokens) / baselineTokens) * 100
			expect(reductionPct).toBeGreaterThanOrEqual(70)

			expect(toolText).toContain('CAPIFlatServerDataProvider')
			expect(toolText).toContain('/api/encryptedDataList')
			expect(toolText).toContain('apps/showcase/server/api/encryptedDataList.get.ts')
		})
	})

	describe('Security & Privacy Invariants on Consumer Fixture', () => {
		const FORBIDDEN_SECRETS = [
			'SUPER_SECRET_FIXTURE_PASSWORD',
			'TOP_SECRET_NEVER_LEAK_12345',
			'FIXTURE_ENCRYPTION_SECRET_KEY_REDACT_ME',
			'SECRET_SEED_LITERAL_HASH_DO_NOT_REVEAL',
			'DO_NOT_EXPOSE_CREDENTIALS',
			'SECRET_API_KEY_123'
		]

		const scopes = ['overview', 'stats', 'components', 'providers', 'presets', 'types', 'sql', 'slice'] as const

		for (const scope of scopes) {
			it(`never leaks any secrets or literals in scope "${scope}"`, async () => {
				const res = await handleInspectProject({
					cwd: fixtureDir,
					scope,
					target: scope === 'slice' ? 'orders' : undefined
				})
				const text = res.content[0].text

				for (const secret of FORBIDDEN_SECRETS) {
					expect(text).not.toContain(secret)
				}

				// Hard cap verification (~3400 chars / ~800 tokens)
				expect(text.length).toBeLessThanOrEqual(4000)
			})
		}

		it('redacts encryption keys in provider options output', async () => {
			const res = await handleInspectProject({
				cwd: fixtureDir,
				scope: 'providers',
				target: 'ordersProvider'
			})
			const text = res.content[0].text

			expect(text).toContain('ordersProvider')
			expect(text).toContain('<redacted>')
			expect(text).not.toContain('SECRET_ENCRYPTION_KEY_MUST_BE_REDACTED')
		})
	})
})
