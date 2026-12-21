import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {
	extractBasicFileFacts,
	resolveImportSource,
	buildProjectGraph,
	patchProjectGraph,
	getOrSyncWorkspaceIndex,
	clearWorkspaceIndexCache,
	handleInspectProject,
	setTestServerRoot
} from '../src/index.js'

describe('Workspace import aliases, auto-imported utils, and function call-site tracking', () => {
	let fixtureDir: string

	beforeEach(() => {
		fixtureDir = mkdtempSync(join(tmpdir(), 'katlux-alias-callsite-'))
		setTestServerRoot(fixtureDir)
	})

	afterEach(() => {
		setTestServerRoot(process.cwd())
		clearWorkspaceIndexCache()
		rmSync(fixtureDir, { recursive: true, force: true })
	})

	describe('resolveImportSource', () => {
		it('resolves tsconfig.json paths (including JSONC comments, baseUrl, and relative extends), #* aliases, workspace packages, and apps/<app>/ Nuxt roots', () => {
			mkdirSync(join(fixtureDir, 'apps/showcase/pages'), { recursive: true })
			mkdirSync(join(fixtureDir, 'apps/showcase/utils'), { recursive: true })
			mkdirSync(join(fixtureDir, 'apps/admin/pages'), { recursive: true })
			mkdirSync(join(fixtureDir, 'apps/admin/utils'), { recursive: true })
			mkdirSync(join(fixtureDir, 'packages/ui-kit/src/runtime/composables'), { recursive: true })
			mkdirSync(join(fixtureDir, 'packages/shared-lib/src/internal'), { recursive: true })

			writeFileSync(
				join(fixtureDir, 'tsconfig.base.json'),
				[
					'{',
					'  // Base path aliases',
					'  "compilerOptions": {',
					'    "baseUrl": ".",',
					'    "paths": {',
					'      "#base/*": ["./packages/shared-lib/src/*"],',
					'    },',
					'  },',
					'}'
				].join('\n')
			)
			writeFileSync(
				join(fixtureDir, 'tsconfig.json'),
				[
					'{',
					'  /* Monorepo path aliases */',
					'  "extends": "./tsconfig.base.json",',
					'  "compilerOptions": {',
					'    "paths": {',
					'      "~/*": ["./apps/showcase/*"],',
					'      "#toolkit/*": ["./packages/ui-kit/src/runtime/*"],',
					'      "#providers": ["./packages/shared-lib/src/providers.ts"]',
					'    }',
					'  }',
					'}'
				].join('\n')
			)
			writeFileSync(
				join(fixtureDir, 'package.json'),
				JSON.stringify({
					name: 'monorepo-fixture',
					private: true,
					workspaces: ['apps/*', 'packages/*']
				})
			)
			writeFileSync(
				join(fixtureDir, 'packages/ui-kit/package.json'),
				JSON.stringify({
					name: '@acme/ui-kit',
					exports: {
						'.': {
							types: './dist/index.d.ts',
							import: './dist/runtime/index.mjs'
						},
						'./composables/*': {
							default: './dist/compiled/composables/*.mjs'
						}
					}
				})
			)
			writeFileSync(
				join(fixtureDir, 'packages/ui-kit/src/runtime/index.ts'),
				'export const UI_VERSION = "1.0.0"\n'
			)
			writeFileSync(
				join(fixtureDir, 'packages/ui-kit/src/runtime/composables/useTheme.ts'),
				'export function useTheme() { return "light" }\n'
			)
			writeFileSync(
				join(fixtureDir, 'packages/shared-lib/package.json'),
				JSON.stringify({
					name: '@acme/shared-lib',
					imports: {
						'#internal/*': './src/internal/*.ts',
						'#pkg-entry': {
							types: './src/entry.ts',
							default: './dist/entry.js'
						}
					},
					exports: {
						'.': './src/index.ts',
						'./math': './src/math.ts'
					}
				})
			)
			writeFileSync(join(fixtureDir, 'packages/shared-lib/src/internal/crypto.ts'), 'export function hash() { return "h" }\n')

			// 1. tsconfig.json paths & relative extends
			expect(resolveImportSource('apps/showcase/pages', '#toolkit/composables/useTheme', fixtureDir)).toBe(
				'packages/ui-kit/src/runtime/composables/useTheme'
			)
			expect(resolveImportSource('apps/showcase/pages', '#providers', fixtureDir)).toBe(
				'packages/shared-lib/src/providers.ts'
			)
			expect(resolveImportSource('apps/showcase/pages', '#base/math', fixtureDir)).toBe(
				'packages/shared-lib/src/math'
			)

			// 2. package.json #* subpath imports
			expect(resolveImportSource('packages/shared-lib/src', '#internal/crypto', fixtureDir)).toBe(
				'packages/shared-lib/src/internal/crypto.ts'
			)
			expect(resolveImportSource('packages/shared-lib/src', '#pkg-entry', fixtureDir)).toBe(
				'packages/shared-lib/src/entry.ts'
			)

			// 3. Monorepo workspace package names & dist->src fallback
			expect(resolveImportSource('apps/showcase/pages', '@acme/shared-lib', fixtureDir)).toBe(
				'packages/shared-lib/src/index.ts'
			)
			expect(resolveImportSource('apps/showcase/pages', '@acme/shared-lib/math', fixtureDir)).toBe(
				'packages/shared-lib/src/math.ts'
			)
			expect(resolveImportSource('apps/showcase/pages', '@acme/ui-kit', fixtureDir)).toBe(
				'packages/ui-kit/src/runtime/index.ts'
			)
			expect(resolveImportSource('apps/showcase/pages', '@acme/ui-kit/composables/useTheme', fixtureDir)).toBe(
				'packages/ui-kit/src/runtime/composables/useTheme.ts'
			)

			// 4. Monorepo apps/<app>/ Nuxt ~/ and @/ isolation
			expect(resolveImportSource('apps/showcase/pages', '~/utils/format', fixtureDir)).toBe(
				'apps/showcase/utils/format'
			)
			expect(resolveImportSource('apps/showcase/pages', '@/components/Card.vue', fixtureDir)).toBe(
				'apps/showcase/components/Card.vue'
			)
			expect(resolveImportSource('apps/admin/pages', '~/utils/users', fixtureDir)).toBe(
				'apps/admin/utils/users'
			)
			expect(resolveImportSource('apps/admin/pages', '@/components/AdminNav.vue', fixtureDir)).toBe(
				'apps/admin/components/AdminNav.vue'
			)
			// Root-level tests still pick up root tsconfig ~/ mapping
			expect(resolveImportSource('tests', '~/utils/format', fixtureDir)).toBe(
				'apps/showcase/utils/format'
			)
			// Rootless fallback still handles apps/<app>/
			expect(resolveImportSource('apps/web/pages', '~/utils/date')).toBe('apps/web/utils/date')

			// 5. External npm packages remain undefined
			expect(resolveImportSource('apps/showcase/pages', 'vue', fixtureDir)).toBeUndefined()
			expect(resolveImportSource('apps/showcase/pages', 'zod', fixtureDir)).toBeUndefined()

			// 6. extractBasicFileFacts integrates alias resolution and call-site extraction
			const extracted = extractBasicFileFacts(
				'apps/showcase/pages/index.vue',
				"<script setup lang=\"ts\">\nimport { useTheme } from '@acme/ui-kit/composables/useTheme'\nconst theme = useTheme()\n</script>",
				'vue-page',
				fixtureDir
			)
			expect(extracted.imports[0]?.resolvedPath).toBe('packages/ui-kit/src/runtime/composables/useTheme.ts')
			expect(extracted.facts.callSites).toContainEqual({
				callee: 'useTheme',
				lineStart: 3,
				lineEnd: 3
			})
		})
	})

	describe('Nuxt auto-imported utils/** indexing', () => {
		it('links un-imported utils/** named & default exports alongside composables/** and stores/** and respects app/server boundaries', async () => {
			mkdirSync(join(fixtureDir, 'apps/web/utils'), { recursive: true })
			mkdirSync(join(fixtureDir, 'apps/web/composables'), { recursive: true })
			mkdirSync(join(fixtureDir, 'apps/web/stores'), { recursive: true })
			mkdirSync(join(fixtureDir, 'apps/web/server/utils'), { recursive: true })
			mkdirSync(join(fixtureDir, 'apps/web/server/api'), { recursive: true })
			mkdirSync(join(fixtureDir, 'apps/web/pages'), { recursive: true })
			mkdirSync(join(fixtureDir, 'apps/admin/pages'), { recursive: true })

			writeFileSync(
				join(fixtureDir, 'package.json'),
				JSON.stringify({ name: 'nuxt-utils-fixture', dependencies: { nuxt: '^3.15.0', vue: '^3.5.0' } })
			)
			writeFileSync(
				join(fixtureDir, 'apps/web/utils/currency.ts'),
				[
					'export interface ICurrencyFormatOptions { currency: string }',
					'export function formatCurrency(amount: number): string {',
					'  return `$${amount.toFixed(2)}`',
					'}'
				].join('\n')
			)
			writeFileSync(
				join(fixtureDir, 'apps/web/utils/slugifyText.ts'),
				[
					'export default function slugifyText(input: string): string {',
					'  return input.toLowerCase()',
					'}'
				].join('\n')
			)
			writeFileSync(
				join(fixtureDir, 'apps/web/composables/useCatalog.ts'),
				'export function useCatalog() { return [] }\n'
			)
			writeFileSync(
				join(fixtureDir, 'apps/web/stores/cart.ts'),
				'export const useCartStore = () => ({ items: [] })\n'
			)
			writeFileSync(
				join(fixtureDir, 'apps/web/server/utils/sessionAuth.ts'),
				'export function verifySessionToken(tok: string): boolean { return tok.length > 0 }\n'
			)
			writeFileSync(
				join(fixtureDir, 'apps/web/server/api/orders.get.ts'),
				[
					'export default defineEventHandler(() => {',
					'  const ok = verifySessionToken("abc")',
					'  return { ok, total: formatCurrency(10) }',
					'})'
				].join('\n')
			)
			writeFileSync(
				join(fixtureDir, 'apps/web/pages/checkout.vue'),
				[
					'<template><div>{{ label }}</div></template>',
					'<script setup lang="ts">',
					'const catalog = useCatalog()',
					'const cart = useCartStore()',
					'function buildLabel(): string {',
					'  const slug = slugifyText("Checkout")',
					'  return `${slug}: ${formatCurrency(42)}`',
					'}',
					'const label = buildLabel()',
					'</script>'
				].join('\n')
			)
			writeFileSync(
				join(fixtureDir, 'apps/admin/pages/dashboard.vue'),
				[
					'<template><div>Admin</div></template>',
					'<script setup lang="ts">',
					'const total = formatCurrency(99)',
					'const allowed = verifySessionToken("tok")',
					'</script>'
				].join('\n')
			)

			const index = await getOrSyncWorkspaceIndex(fixtureDir)

			const pageNode = index.graph.getNode('apps/web/pages/checkout.vue')!
			expect(pageNode.uses.has('apps/web/utils/currency.ts')).toBe(true)
			expect(pageNode.uses.has('apps/web/utils/slugifyText.ts')).toBe(true)
			expect(pageNode.uses.has('apps/web/composables/useCatalog.ts')).toBe(true)
			expect(pageNode.uses.has('apps/web/stores/cart.ts')).toBe(true)

			// Server route can use server/utils/** and app utils/**
			const routeNode = index.graph.getNode('apps/web/server/api/orders.get.ts')!
			expect(routeNode.uses.has('apps/web/server/utils/sessionAuth.ts')).toBe(true)
			expect(routeNode.uses.has('apps/web/utils/currency.ts')).toBe(true)

			// Negative: other apps do NOT cross-import apps/web utils or server/utils
			const adminPageNode = index.graph.getNode('apps/admin/pages/dashboard.vue')!
			expect(adminPageNode.uses.has('apps/web/utils/currency.ts')).toBe(false)
			expect(adminPageNode.uses.has('apps/web/server/utils/sessionAuth.ts')).toBe(false)

			// Negative: type-only exports in utils/ are not indexed as callable auto-imports
			const typeNode = index.graph.getNode('apps/web/utils/currency.ts#ICurrencyFormatOptions')
			expect(typeNode?.usedBy.has('apps/web/pages/checkout.vue')).toBe(false)
			expect(typeNode?.usedBy.has('apps/web/server/api/orders.get.ts')).toBe(false)
			expect(typeNode?.metadata?.callers).toBeUndefined()

			// Slice on page surfaces auto-imported utils alongside composables & stores
			const pageSlice = await handleInspectProject({
				scope: 'slice',
				target: 'apps/web/pages/checkout.vue',
				cwd: fixtureDir
			})
			expect(pageSlice.content[0].text).toContain('Auto-Imported Composables & Stores:')
			expect(pageSlice.content[0].text).toContain('formatCurrency')
			expect(pageSlice.content[0].text).toContain('slugifyText')
			expect(pageSlice.content[0].text).toContain('useCatalog')
			expect(pageSlice.content[0].text).toContain('useCartStore')

			// Slice on util function surfaces auto-imported call sites with exact [Lstart-Lend] in usedBy
			const utilSlice = await handleInspectProject({
				scope: 'slice',
				target: 'formatCurrency',
				cwd: fixtureDir
			})
			const utilText = utilSlice.content[0].text
			expect(utilText).toContain('apps/web/utils/currency.ts -> fn formatCurrency(amount: number): string [L2-L4]')
			expect(utilText).toContain('usedBy:')
			expect(utilText).toContain('apps/web/pages/checkout.vue#buildLabel [L7-L7]')
			expect(utilText).toContain('apps/web/server/api/orders.get.ts [L3-L3]')
		})
	})

	describe('Cross-file, intra-file, alias, and class method call-site edges in slice usedBy', () => {
		it('records exact [Lstart-Lend] caller-to-callee edges across alias imports, intra-file calls, and class methods, and keeps incremental patch parity', async () => {
			mkdirSync(join(fixtureDir, 'apps/shop/pages'), { recursive: true })
			mkdirSync(join(fixtureDir, 'apps/shop/utils'), { recursive: true })
			mkdirSync(join(fixtureDir, 'packages/billing/src'), { recursive: true })

			writeFileSync(
				join(fixtureDir, 'package.json'),
				JSON.stringify({
					name: 'callsite-monorepo',
					private: true,
					workspaces: ['apps/*', 'packages/*']
				})
			)
			writeFileSync(
				join(fixtureDir, 'tsconfig.json'),
				JSON.stringify({
					compilerOptions: {
						baseUrl: '.',
						paths: {
							'#billing/*': ['./packages/billing/src/*']
						}
					}
				})
			)
			writeFileSync(
				join(fixtureDir, 'packages/billing/package.json'),
				JSON.stringify({
					name: '@acme/billing',
					exports: { '.': './src/index.ts' }
				})
			)

			writeFileSync(
				join(fixtureDir, 'apps/shop/utils/pricing.ts'),
				[
					'export function applyTax(amount: number): number {',
					'  return amount * 1.2',
					'}',
					'',
					'export function computeTotal(subtotal: number): number {',
					'  return applyTax(subtotal)',
					'}'
				].join('\n')
			)

			writeFileSync(
				join(fixtureDir, 'packages/billing/src/OrderService.ts'),
				[
					'export class OrderService {',
					'  private normalizeTotal(value: number): number {',
					'    return Math.max(0, value)',
					'  }',
					'',
					'  calculateInvoice(amount: number): number {',
					'    return this.normalizeTotal(amount)',
					'  }',
					'}'
				].join('\n')
			)
			writeFileSync(
				join(fixtureDir, 'packages/billing/src/index.ts'),
				"export { OrderService } from './OrderService.js'\n"
			)

			writeFileSync(
				join(fixtureDir, 'apps/shop/pages/invoice.vue'),
				[
					'<template><div>{{ summary }}</div></template>',
					'<script setup lang="ts">',
					"import { computeTotal } from '~/utils/pricing'",
					"import { OrderService } from '#billing/OrderService'",
					'',
					'const svc = new OrderService()',
					'',
					'function loadInvoice(amount: number): number {',
					'  const taxed = computeTotal(',
					'    amount',
					'  )',
					'  return svc.calculateInvoice(taxed)',
					'}',
					'',
					'const summary = loadInvoice(100)',
					'</script>'
				].join('\n')
			)

			const index = await getOrSyncWorkspaceIndex(fixtureDir, { watch: false })

			// 1. Cross-file multiline call via ~/ alias in apps/shop
			const computeTotalNode = index.graph.getNode('apps/shop/utils/pricing.ts#computeTotal')!
			expect(computeTotalNode.usedBy.has('apps/shop/pages/invoice.vue#loadInvoice')).toBe(true)
			expect(computeTotalNode.metadata?.callers).toContainEqual({
				sourceId: 'apps/shop/pages/invoice.vue#loadInvoice',
				lineStart: 9,
				lineEnd: 11
			})

			// 2. Intra-file function call edge: computeTotal -> applyTax [L6-L6]
			const applyTaxNode = index.graph.getNode('apps/shop/utils/pricing.ts#applyTax')!
			expect(applyTaxNode.usedBy.has('apps/shop/utils/pricing.ts#computeTotal')).toBe(true)
			expect(applyTaxNode.metadata?.callers).toContainEqual({
				sourceId: 'apps/shop/utils/pricing.ts#computeTotal',
				lineStart: 6,
				lineEnd: 6
			})

			// 3. Cross-file class method call via #billing/* alias: invoice.vue#loadInvoice -> OrderService.calculateInvoice [L12-L12]
			const calcMethodNode = index.graph.getNode('packages/billing/src/OrderService.ts#OrderService.calculateInvoice')!
			expect(calcMethodNode.usedBy.has('apps/shop/pages/invoice.vue#loadInvoice')).toBe(true)
			expect(calcMethodNode.metadata?.callers).toContainEqual({
				sourceId: 'apps/shop/pages/invoice.vue#loadInvoice',
				lineStart: 12,
				lineEnd: 12
			})

			// 4. Intra-file class method call via this.normalizeTotal [L7-L7]
			const normMethodNode = index.graph.getNode('packages/billing/src/OrderService.ts#OrderService.normalizeTotal')!
			expect(normMethodNode.usedBy.has('packages/billing/src/OrderService.ts#OrderService.calculateInvoice')).toBe(true)
			expect(normMethodNode.metadata?.callers).toContainEqual({
				sourceId: 'packages/billing/src/OrderService.ts#OrderService.calculateInvoice',
				lineStart: 7,
				lineEnd: 7
			})

			// 5. katlux_inspect_project slice usedBy surfacing for functions
			const fnSlice = await handleInspectProject({
				scope: 'slice',
				target: 'applyTax',
				cwd: fixtureDir
			})
			expect(fnSlice.content[0].text).toContain('usedBy: apps/shop/utils/pricing.ts#computeTotal [L6-L6]')

			const crossFnSlice = await handleInspectProject({
				scope: 'slice',
				target: 'computeTotal',
				cwd: fixtureDir
			})
			expect(crossFnSlice.content[0].text).toContain('usedBy: apps/shop/pages/invoice.vue#loadInvoice [L9-L11]')

			// 6. katlux_inspect_project slice usedBy surfacing for class methods
			const classSlice = await handleInspectProject({
				scope: 'slice',
				target: 'OrderService',
				cwd: fixtureDir
			})
			const classText = classSlice.content[0].text
			expect(classText).toContain('calculateInvoice(amount: number) => number [L6-L8]')
			expect(classText).toContain('usedBy: apps/shop/pages/invoice.vue#loadInvoice [L12-L12]')
			expect(classText).toContain('normalizeTotal(value: number) => number [L2-L4]')
			expect(classText).toContain('usedBy: packages/billing/src/OrderService.ts#OrderService.calculateInvoice [L7-L7]')

			// 7. Incremental patchProjectGraph parity after removing caller file
			const workingFiles = new Map(index.files)
			const incGraph = buildProjectGraph(workingFiles, [], fixtureDir)
			workingFiles.delete('apps/shop/pages/invoice.vue')
			const patched = patchProjectGraph(
				incGraph,
				workingFiles,
				{ deletedFiles: ['apps/shop/pages/invoice.vue'] },
				[],
				fixtureDir
			)
			const coldAfter = buildProjectGraph(workingFiles, [], fixtureDir)
			expect(patched.graph.getNode('apps/shop/utils/pricing.ts#computeTotal')?.metadata?.callers).toBeUndefined()
			expect(
				patched.graph.getNode('packages/billing/src/OrderService.ts#OrderService.calculateInvoice')?.metadata?.callers
			).toBeUndefined()
			expect(
				patched.graph.getNode('apps/shop/utils/pricing.ts#applyTax')?.metadata?.callers
			).toEqual(coldAfter.getNode('apps/shop/utils/pricing.ts#applyTax')?.metadata?.callers)
		})
	})
})
