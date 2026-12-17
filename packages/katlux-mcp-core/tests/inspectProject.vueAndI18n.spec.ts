import { describe, it, expect, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {
	handleInspectProject,
	clearWorkspaceIndexCache,
	getOrSyncWorkspaceIndex,
	analyzeTypesAndClasses,
	analyzeVueComponent,
	analyzeLocaleFile,
	extractI18nCalls,
	isInspectableSourceFile,
	setTestServerRoot
} from '../src/index.js'

const createdDirs: string[] = []

function makeFixture(): string {
	const dir = mkdtempSync(join(tmpdir(), 'katlux-vue-i18n-core-'))
	setTestServerRoot(dir)
	createdDirs.push(dir)
	writeFileSync(
		join(dir, 'package.json'),
		JSON.stringify({ name: 'vue-i18n-app', dependencies: { vue: '^3.5.0', nuxt: '^3.15.0' } })
	)
	return dir
}

afterEach(() => {
	setTestServerRoot(process.cwd())
	clearWorkspaceIndexCache()
	while (createdDirs.length > 0) {
		const dir = createdDirs.pop()!
		rmSync(dir, { recursive: true, force: true })
	}
})

describe('Vue Reactive Ranges, Auto-Imports, Provide/Inject & i18n Indexing', () => {
	describe('SFC Block Ranges & Reactive Declarations', () => {
		it('extracts <template>, <script setup>, and <style> ranges even with nested <template #slot>', () => {
			const sfc = [
				'<template>',
				'  <div class="wrapper">',
				'    <template v-if="ready">',
				'      <span>OK</span>',
				'    </template>',
				'  </div>',
				'</template>',
				'',
				'<script setup lang="ts">',
				'const title = computed(() => "Hello")',
				'</script>',
				'',
				'<style scoped lang="scss">',
				'.wrapper { color: red; }',
				'</style>'
			].join('\n')

			const vueRes = analyzeVueComponent('components/Nested.vue', sfc)
			expect(vueRes.templateRange).toEqual([1, 7])
			expect(vueRes.scriptRange).toEqual([9, 11])
			expect(vueRes.scriptIsSetup).toBe(true)
			expect(vueRes.styleRanges).toEqual([[13, 15]])
		})

		it('extracts computed, watch, watchEffect, and arrow functions with exact [Lstart-Lend]', () => {
			const sfc = [
				'<template>',
				'  <div>{{ doubled }}</div>',
				'</template>',
				'',
				'<script setup lang="ts">',
				'const props = defineProps<{ count: number; query: string }>()',
				'',
				'const doubled = computed<number>(() => {',
				'  return props.count * 2',
				'})',
				'',
				'watch(() => props.query, (nextVal) => {',
				'  console.log(nextVal)',
				'})',
				'',
				'watchEffect(() => {',
				'  console.log(props.count)',
				'})',
				'',
				'const syncState = (flag: boolean): void => {',
				'  const innerHelper = () => flag',
				'  innerHelper()',
				'}',
				'</script>'
			].join('\n')

			const res = analyzeTypesAndClasses('components/Counter.vue', sfc)
			const byName = new Map(res.types.map(t => [t.name, t]))

			expect(byName.get('doubled')).toMatchObject({
				kind: 'computed',
				lineStart: 8,
				lineEnd: 10
			})
			expect(byName.get('watch(() => props.query)')).toMatchObject({
				kind: 'watch',
				signature: '(() => props.query)',
				lineStart: 12,
				lineEnd: 14
			})
			expect(byName.get('watchEffect')).toMatchObject({
				kind: 'watch',
				signature: '()',
				lineStart: 16,
				lineEnd: 18
			})
			expect(byName.get('syncState')).toMatchObject({
				kind: 'function',
				signature: '(flag: boolean): void',
				lineStart: 20,
				lineEnd: 23
			})
			expect(byName.has('innerHelper')).toBe(false)
		})

		it('indexes CodeBlock.vue in KatluxShowcase with exact reactive ranges and SFC sections', { timeout: 30000 }, async () => {
			const res = await handleInspectProject({
				scope: 'slice',
				target: 'CodeBlock.vue',
				cwd: process.cwd()
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			const codeBlockLines = readFileSync(
				join(process.cwd(), 'apps/showcase/components/CodeBlock.vue'),
				'utf8'
			).split(/\r?\n/)
			let lastStyleEndLine = -1
			for (let i = codeBlockLines.length - 1; i >= 0; i--) {
				if (codeBlockLines[i].trim() === '</style>') {
					lastStyleEndLine = i + 1
					break
				}
			}
			expect(lastStyleEndLine).toBeGreaterThan(211)
			expect(text).toContain(
				`sections: <template L1-L11> <script setup L13-L188> <style L190-L209> <style L211-L${lastStyleEndLine}>`
			)
			expect(text).toContain('computed highlighted [L115-L139]')
			expect(text).toContain('computed displayLang [L170-L181]')
			expect(text).toContain('fn syncCode() [L159-L165]')
		})
	})

	describe('Nuxt Auto-Import (use*) & provide/inject Graph', () => {
		it('links un-imported workspace composables & stores in ProjectGraph and surfaces them in slice', async () => {
			const dir = makeFixture()
			mkdirSync(join(dir, 'composables'), { recursive: true })
			mkdirSync(join(dir, 'stores'), { recursive: true })
			mkdirSync(join(dir, 'pages'), { recursive: true })

			writeFileSync(
				join(dir, 'composables/useOrders.ts'),
				[
					'export function useOrders() {',
					'  return { orders: [] }',
					'}'
				].join('\n')
			)
			writeFileSync(
				join(dir, 'stores/cart.ts'),
				[
					'export const useCartStore = () => ({ items: [] })'
				].join('\n')
			)
			writeFileSync(
				join(dir, 'pages/orders.vue'),
				[
					'<template><div>Orders</div></template>',
					'<script setup lang="ts">',
					'const { orders } = useOrders()',
					'const cart = useCartStore()',
					'const route = useRoute()',
					'const localVal = useUnknownLocalHelper()',
					'</script>'
				].join('\n')
			)

			const index = await getOrSyncWorkspaceIndex(dir)
			const pageNode = index.graph.getNode('pages/orders.vue')!
			const composableNode = index.graph.getNode('composables/useOrders.ts')!
			const storeNode = index.graph.getNode('stores/cart.ts')!

			expect(pageNode.uses.has('composables/useOrders.ts')).toBe(true)
			expect(pageNode.uses.has('stores/cart.ts')).toBe(true)
			expect(composableNode.usedBy.has('pages/orders.vue')).toBe(true)
			expect(storeNode.usedBy.has('pages/orders.vue')).toBe(true)

			// Negative: unknown/standard primitives must NOT create dangling graph nodes
			expect(index.graph.getNode('useRoute')).toBeUndefined()
			expect(index.graph.getNode('katlux#useRoute')).toBeUndefined()
			expect(index.graph.getNode('useUnknownLocalHelper')).toBeUndefined()
			expect(Array.from(pageNode.uses).some(u => u.includes('useRoute') || u.includes('useUnknownLocalHelper'))).toBe(false)

			const sliceRes = await handleInspectProject({
				scope: 'slice',
				target: 'pages/orders.vue',
				cwd: dir
			})
			const text = sliceRes.content[0].text
			expect(text).toContain('Auto-Imported Composables & Stores:')
			expect(text).toContain('auto-imported: useOrders, useCartStore')
			expect(text).not.toContain('useUnknownLocalHelper')
			expect(text).not.toContain('useRoute')
		})

		it('wires provide/inject hub nodes (both InjectionKey symbols and string keys) into ProjectGraph and slice', async () => {
			const dir = makeFixture()
			mkdirSync(join(dir, 'utils'), { recursive: true })
			mkdirSync(join(dir, 'components'), { recursive: true })

			writeFileSync(
				join(dir, 'utils/keys.ts'),
				'export const TABS_KEY = Symbol("tabs")'
			)
			writeFileSync(
				join(dir, 'components/TabsContainer.vue'),
				[
					'<template><div><slot /></div></template>',
					'<script setup lang="ts">',
					"import { TABS_KEY } from '~/utils/keys'",
					'provide(TABS_KEY, { active: 0 })',
					"provide('theme-mode', 'dark')",
					'</script>'
				].join('\n')
			)
			writeFileSync(
				join(dir, 'components/TabPane.vue'),
				[
					'<template><div>Pane</div></template>',
					'<script setup lang="ts">',
					"import { TABS_KEY } from '~/utils/keys'",
					'const tabs = inject(TABS_KEY)',
					"const mode = inject('theme-mode', 'light')",
					'</script>'
				].join('\n')
			)

			const index = await getOrSyncWorkspaceIndex(dir)
			const symbolHub = index.graph.getNode('provide#TABS_KEY')
			const strHub = index.graph.getNode('provide#theme-mode')

			expect(symbolHub).toBeDefined()
			expect(symbolHub!.uses.has('components/TabsContainer.vue')).toBe(true)
			expect(symbolHub!.usedBy.has('components/TabPane.vue')).toBe(true)

			expect(strHub).toBeDefined()
			expect(strHub!.uses.has('components/TabsContainer.vue')).toBe(true)
			expect(strHub!.usedBy.has('components/TabPane.vue')).toBe(true)

			const sliceRes = await handleInspectProject({
				scope: 'slice',
				target: 'TabPane.vue',
				cwd: dir
			})
			const text = sliceRes.content[0].text
			expect(text).toContain('Provide / Inject:')
			expect(text).toContain('provide#TABS_KEY: provided by components/TabsContainer.vue:L4 -> injected by components/TabPane.vue:L4')
			expect(text).toContain('provide#theme-mode: provided by components/TabsContainer.vue:L5 -> injected by components/TabPane.vue:L5')
			expect(text).toContain('components/TabsContainer.vue')
		})
	})

	describe('i18n Key Indexing & Warm Cache Invalidation', () => {
		it('classifies locale files while classifying tsconfig.json as config and skipping lockfiles', () => {
			expect(isInspectableSourceFile('locales/en.json')).toMatchObject({ inspectable: true, kind: 'locale' })
			expect(isInspectableSourceFile('i18n/tr.ts')).toMatchObject({ inspectable: true, kind: 'locale' })
			expect(isInspectableSourceFile('src/lang/en.json')).toMatchObject({ inspectable: true, kind: 'locale' })
			expect(isInspectableSourceFile('locales/tsconfig.json')).toMatchObject({ inspectable: true, kind: 'config' })
			expect(isInspectableSourceFile('package-lock.json').inspectable).toBe(false)
			expect(isInspectableSourceFile('package.json')).toMatchObject({ inspectable: true, kind: 'config' })
		})

		it('flattens nested JSON and TS locale keys with 1-based line ranges and resolves static vs dynamic calls', async () => {
			const dir = makeFixture()
			mkdirSync(join(dir, 'locales'), { recursive: true })
			mkdirSync(join(dir, 'pages'), { recursive: true })

			writeFileSync(
				join(dir, 'locales/en.json'),
				[
					'{',
					'  "datatable": {',
					'    "bulkActions": {',
					'      "selected": "{count} selected"',
					'    }',
					'  },',
					'  "common": {',
					'    "save": "Save"',
					'  }',
					'}'
				].join('\n')
			)
			writeFileSync(
				join(dir, 'locales/tr.json'),
				[
					'{',
					'  "datatable": {',
					'    "bulkActions": {',
					'      "selected": "{count} seçildi"',
					'    }',
					'  }',
					'}'
				].join('\n')
			)
			writeFileSync(
				join(dir, 'pages/billing.vue'),
				[
					'<template>',
					'  <div>',
					`    <span>{{ $t('datatable.bulkActions.selected') }}</span>`,
					`    <button>{{ t('common.save') }}</button>`,
					`    <span>{{ t(\`status.\${code}\`) }}</span>`,
					`    <span>{{ t('orders.missingKey') }}</span>`,
					'  </div>',
					'</template>',
					'<script setup lang="ts">',
					"const code = 'paid'",
					'</script>'
				].join('\n')
			)

			const localeParsed = analyzeLocaleFile('locales/en.json', [
				'{',
				'  "datatable": {',
				'    "bulkActions": {',
				'      "selected": "{count} selected"',
				'    }',
				'  }',
				'}'
			].join('\n'))
			expect(localeParsed.localeKeys).toEqual([
				{ key: 'datatable.bulkActions.selected', locale: 'en', lineStart: 4, lineEnd: 4 }
			])

			const tsLocaleParsed = analyzeLocaleFile('i18n/en.ts', [
				'export default {',
				'  orders: {',
				"    heading: 'Orders'",
				'  }',
				'}'
			].join('\n'))
			expect(tsLocaleParsed.localeKeys).toEqual([
				{ key: 'orders.heading', locale: 'en', lineStart: 3, lineEnd: 3 }
			])

			const calls = extractI18nCalls(
				'pages/billing.vue',
				`<template>\n  <span>{{ $t('datatable.bulkActions.selected') }}</span>\n  <span>{{ t(\`status.\${code}\`) }}</span>\n</template>`
			)
			expect(calls).toEqual([
				{ key: 'datatable.bulkActions.selected', line: 2, isDynamic: false },
				{ key: '`status.${code}`', line: 3, isDynamic: true }
			])

			const sliceRes = await handleInspectProject({
				scope: 'slice',
				target: 'billing.vue',
				cwd: dir
			})
			const text = sliceRes.content[0].text
			expect(text).toContain('i18n Keys:')
			expect(text).toContain("t('datatable.bulkActions.selected') -> en:locales/en.json[L4-L4], tr:locales/tr.json[L4-L4]")
			expect(text).toContain("t('common.save') -> en:locales/en.json[L8-L8] [warning: missing in tr]")
			expect(text).toContain('t(`status.${code}`) [dynamic]')
			expect(text).toContain("t('orders.missingKey') [warning: missing in en, tr]")
		})

		it('updates i18n key map and Layer 2 auto-import graph on warm delta reparse', async () => {
			const dir = makeFixture()
			mkdirSync(join(dir, 'locales'), { recursive: true })
			mkdirSync(join(dir, 'composables'), { recursive: true })
			mkdirSync(join(dir, 'pages'), { recursive: true })

			const enPath = join(dir, 'locales/en.json')
			const compPath = join(dir, 'composables/useCatalog.ts')
			const pagePath = join(dir, 'pages/catalog.vue')

			writeFileSync(enPath, '{\n  "catalog": {\n    "title": "Catalog"\n  }\n}\n')
			writeFileSync(compPath, 'export function useCatalog() { return [] }\n')
			writeFileSync(
				pagePath,
				'<template><h1>{{ t("catalog.title") }}</h1></template>\n<script setup lang="ts">\nconst items = useCatalog()\n</script>\n'
			)

			const idx1 = await getOrSyncWorkspaceIndex(dir)
			expect(idx1.i18nSummary?.keys.has('catalog.subtitle')).toBe(false)
			expect(idx1.graph.getNode('pages/catalog.vue')?.uses.has('composables/useCatalog.ts')).toBe(true)

			// Modify locale file and composable (bump mtime/size)
			const future = new Date(Date.now() + 2000)
			writeFileSync(enPath, '{\n  "catalog": {\n    "title": "Catalog",\n    "subtitle": "All items"\n  }\n}\n')
			utimesSync(enPath, future, future)

			writeFileSync(compPath, 'export function useCatalogV2() { return [] }\n')
			utimesSync(compPath, future, future)

			const idx2 = await getOrSyncWorkspaceIndex(dir)
			expect(idx2.stats.reparsed).toBeGreaterThanOrEqual(2)
			expect(idx2.i18nSummary?.keys.get('catalog.subtitle')).toEqual([
				{ filePath: 'locales/en.json', locale: 'en', lineStart: 4, lineEnd: 4 }
			])
			// Old useCatalog export was removed, so edge should be gone after Layer 2 rebuild
			expect(idx2.graph.getNode('pages/catalog.vue')?.uses.has('composables/useCatalog.ts')).toBe(false)
		})
	})
})
