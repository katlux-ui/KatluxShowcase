import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createApp, defineComponent, h, nextTick } from 'vue'
import { build, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { katlux } from '../../src/vite'
import { createKatlux, useKatluxPreset, registerPresetComponents, clearPresetComponentCache } from '../../src/vue'
import { resetStandaloneKatluxState } from '../../src/runtime/composables/useKatluxContext'
import KButton from '../../src/runtime/components/KButton/KButton.global.vue'
import KBaseLink from '../../src/runtime/components/KBaseLink/KBaseLink.global.vue'
import KBulkActions from '../../src/runtime/components/KBulkActions/KBulkActions.global.vue'
import KCheckbox from '../../src/runtime/components/KCheckbox/KCheckbox.global.vue'
import KDatatable from '../../src/runtime/components/KDatatable/KDatatable.global.vue'
import KIcon from '../../src/runtime/components/KIcon/KIcon.global.vue'
import KLoader from '../../src/runtime/components/KLoader/KLoader.global.vue'
import KPagination from '../../src/runtime/components/KPagination/KPagination.global.vue'
import KTooltip from '../../src/runtime/components/KTooltip/KTooltip.global.vue'
import { modern as modernVite } from '../../../katlux-preset-modern/src/vite'
import { modern as modernVue } from '../../../katlux-preset-modern/src/vue'
import { dark as darkVite } from '../../../katlux-preset-dark/src/vite'
import { dark as darkVue } from '../../../katlux-preset-dark/src/vue'
import { charts as chartsVite } from '../../../katlux-block-charts/src/vite'
import { charts as chartsVue } from '../../../katlux-block-charts/src/vue'
import { ecommerce as ecommerceVite } from '../../../katlux-block-ecommerce/src/vite'
import { ecommerce as ecommerceVue } from '../../../katlux-block-ecommerce/src/vue'

const repoRoot = resolve(__dirname, '../../../..')
const toolkitVueEntry = join(repoRoot, 'packages/katlux-toolkit/src/vue.ts')
const toolkitTypesEntry = join(repoRoot, 'packages/katlux-toolkit/types.ts')
const providersEntry = join(repoRoot, 'packages/katlux-providers/services/index.ts')
const modernVueEntry = join(repoRoot, 'packages/katlux-preset-modern/src/vue.ts')
const darkVueEntry = join(repoRoot, 'packages/katlux-preset-dark/src/vue.ts')

const workspaceRequire = createRequire(join(repoRoot, 'package.json'))
const vueEntry = workspaceRequire.resolve('vue/dist/vue.runtime.esm-bundler.js')

function workspaceAliasPlugin(): Plugin {
	return {
		name: 'test:workspace-aliases',
		resolveId(id) {
			if (id === 'vue') return vueEntry
			if (id === '@katlux/toolkit/vue') return toolkitVueEntry
			if (id === '@katlux/toolkit/types') return toolkitTypesEntry
			if (id === '@katlux/providers') return providersEntry
			if (id === '@katlux/preset-modern/vue') return modernVueEntry
			if (id === '@katlux/preset-dark/vue') return darkVueEntry
			return null
		}
	}
}

describe('Standalone Vue 3 + Vite CSR Integration', () => {
	const tempDirs: string[] = []

	function createTempApp(files: Record<string, string>): string {
		const dir = mkdtempSync(join(tmpdir(), 'katlux-standalone-csr-'))
		tempDirs.push(dir)
		for (const [relPath, content] of Object.entries(files)) {
			const absPath = join(dir, relPath)
			mkdirSync(join(absPath, '..'), { recursive: true })
			writeFileSync(absPath, content, 'utf-8')
		}
		return dir
	}

	afterAll(() => {
		for (const dir of tempDirs) {
			rmSync(dir, { recursive: true, force: true })
		}
	})

	it('builds a zero-import Vue 3 CSR app with Pug, SCSS mixins, stacked presets, DataProvider, and custom local preset override without Nuxt', async () => {
		const appDir = createTempApp({
			'package.json': JSON.stringify({ name: 'standalone-csr-app', private: true, type: 'module' }),
			'index.html': `<!doctype html><html><body><div id="app"></div><script type="module" src="/src/main.ts"></script></body></html>`,
			'src/main.ts': `
import { createApp } from 'vue'
import { createKatlux } from '@katlux/toolkit/vue'
import { modern } from '@katlux/preset-modern/vue'
import { dark } from '@katlux/preset-dark/vue'
import App from './App.vue'

const app = createApp(App)
app.use(createKatlux({
	katluxToolkit: {
		activePreset: ['dark', 'modern'],
		presetList: [
			{ name: 'Default', value: 'default' },
			{ name: 'Modern', value: 'modern' },
			{ name: 'Dark', value: 'dark' },
			{ name: 'Custom', value: 'custom' },
			{ name: 'Dark over Modern', value: ['dark', 'modern'] }
		]
	},
	katluxProviders: {
		locale: 'en-US'
	},
	presets: [modern(), dark()],
	toastPortal: false
}))
app.mount('#app')
`,
			'src/presets/custom/assets/css-variables.css': `[data-preset~="custom"] { --primary-500: #10b981; }`,
			'src/presets/custom/components/KButton/KButton.vue': `
<script setup lang="ts">
defineProps<{ buttonClasses?: unknown; isDisabled?: boolean }>()
</script>
<template lang="pug">
button.custom-preset-btn(:disabled="isDisabled")
	slot
</template>
`,
			'src/App.vue': `
<script setup lang="ts">
const { activePreset, setPreset } = useKatluxPreset()
const dp = new CFlatClientDataProvider({
	data: [
		{ id: 1, name: 'Alpha' },
		{ id: 2, name: 'Beta' }
	]
})
const switchToCustom = () => setPreset(['custom', 'modern'])
</script>
<template lang="pug">
.standalone-shell
	KButton(@click="switchToCustom") Switch Preset ({{ activePreset }})
	KBaseLink(href="https://katlux.dev") External
	span.row-count {{ dp.allData.length }}
</template>
<style lang="scss" scoped>
.standalone-shell {
	@include flex(column, flex-start, stretch);
	padding: var(--component-gap, 8px);
}
</style>
`
		})

		const result = await build({
			root: appDir,
			logLevel: 'silent',
			plugins: [
				workspaceAliasPlugin(),
				vue(),
				katlux({
					presets: [modernVite(), darkVite()],
					blocks: [chartsVite(), ecommerceVite()]
				})
			],
			build: {
				write: true,
				outDir: 'dist',
				minify: false
			}
		})

		expect(result).toBeTruthy()
		expect(existsSync(join(appDir, 'dist/index.html'))).toBe(true)
		expect(existsSync(join(appDir, 'src/katlux-auto-imports.d.ts'))).toBe(true)

		// Verify generated declaration covers toolkit, block components, composables, and providers
		const dts = readFileSync(join(appDir, 'src/katlux-auto-imports.d.ts'), 'utf-8')
		expect(dts).toContain('KButton:')
		expect(dts).toContain('KBaseLink:')
		expect(dts).toContain('KBarChart:')
		expect(dts).toContain('KProductList:')
		expect(dts).toContain('const useKatluxPreset:')
		expect(dts).toContain('const CFlatClientDataProvider:')

		// Verify CSS bundle includes default, modern, dark, and custom local preset variables without error
		const assetsDir = join(appDir, 'dist/assets')
		expect(existsSync(assetsDir)).toBe(true)
		const cssFiles = readdirSync(assetsDir).filter((f) => f.endsWith('.css'))
		expect(cssFiles.length).toBeGreaterThan(0)
		const cssBundle = cssFiles.map((f) => readFileSync(join(assetsDir, f), 'utf-8')).join('\n')
		expect(cssBundle).toContain('--primary-500: #10b981')
		expect(cssBundle).toContain('display: flex')

		// Verify JS bundle does NOT reference #app or Nuxt runtime
		const jsFiles = readdirSync(assetsDir).filter((f) => f.endsWith('.js'))
		expect(jsFiles.length).toBeGreaterThan(0)
		const combinedJs = jsFiles.map((f) => readFileSync(join(assetsDir, f), 'utf-8')).join('\n')
		expect(combinedJs).not.toMatch(/from\s+["']#app["']/)
		expect(combinedJs).toContain('custom-preset-btn')
		expect(combinedJs).toContain('standalone-shell')
	}, 60000)

	it('mounts standalone Vue 3 CSR app with stacked preset switching, ADataProvider binding, custom local preset override, and official preset/block descriptors', async () => {
		clearPresetComponentCache()
		resetStandaloneKatluxState()
		document.cookie = 'katlux-active-preset=; path=/; max-age=0'

		const CustomKButton = defineComponent({
			name: 'CustomKButton',
			props: { isDisabled: Boolean },
			setup(props, { slots }) {
				return () => h('button', { class: 'custom-override-btn', disabled: props.isDisabled }, slots.default?.())
			}
		})

		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData([
			{ id: 1, name: 'Row Alpha' },
			{ id: 2, name: 'Row Beta' }
		])

		let setPresetFn: ((p: string | string[]) => void) | null = null
		const container = document.createElement('div')
		document.body.appendChild(container)

		const App = defineComponent({
			setup() {
				const { activePreset, setPreset } = useKatluxPreset()
				setPresetFn = setPreset
				return () => h('div', { class: 'app-root', 'data-active': Array.isArray(activePreset.value) ? activePreset.value.join(',') : activePreset.value }, [
					h(KButton, null, { default: () => 'Action' }),
					h(KBaseLink, { href: 'https://katlux.dev' }, { default: () => 'Docs' }),
					h(KDatatable, {
						dataProvider: dp,
						visibleFields: ['name'],
						columnHeaders: { name: 'Name' }
					})
				])
			}
		})

		const app = createApp(App)
		app.use(createKatlux({
			katluxToolkit: {
				activePreset: ['dark', 'modern'],
				presetList: [
					{ name: 'Default', value: 'default' },
					{ name: 'Dark over Modern', value: ['dark', 'modern'] },
					{ name: 'Custom', value: ['custom', 'modern'] }
				]
			},
			katluxProviders: { locale: 'en-US' },
			presets: [modernVue(), darkVue()],
			blocks: [chartsVue(), ecommerceVue()],
			components: { KBaseLink, KBulkActions, KButton, KCheckbox, KIcon, KLoader, KPagination, KTooltip },
			toastPortal: false
		}))
		registerPresetComponents('custom', { './components/KButton/KButton.vue': CustomKButton })
		app.mount(container)
		await dp.loadPageData()
		await flushPromises()
		await vi.waitFor(async () => {
			await flushPromises()
			await nextTick()
			expect(container.textContent).toContain('Row Alpha')
		}, { timeout: 5000, interval: 25 })

		// Official blocks registered globally
		expect(app.component('KBarChart')).toBeTruthy()
		expect(app.component('KProductList')).toBeTruthy()
		// Stacked preset applied on <html>
		expect(document.documentElement.getAttribute('data-preset')).toBe('default dark modern')
		// External link resolved to native <a>
		const anchor = container.querySelector('a')
		expect(anchor?.getAttribute('href')).toBe('https://katlux.dev')
		// ADataProvider bound rows rendered
		expect(container.textContent).toContain('Row Alpha')
		expect(container.textContent).toContain('Row Beta')

		// Switch to stacked custom local preset override
		setPresetFn!(['custom', 'modern'])
		await vi.waitFor(async () => {
			await flushPromises()
			await nextTick()
			expect(container.querySelector('.custom-override-btn')?.textContent).toContain('Action')
		}, { timeout: 5000, interval: 25 })
		expect(document.documentElement.getAttribute('data-preset')).toBe('default custom modern')

		app.unmount()
		container.remove()
	})
})
