import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Plugin, ResolvedConfig, UserConfig } from 'vite'
import { pathToFileURL } from 'node:url'
import { katlux } from '../src/vite'
import { extractUnimportedIdentifiers, kebabToPascal, resolveToolkitPaths, scanComponentsDir } from '../src/shared/presetDiscovery'
import { modern as modernVite } from '../../katlux-preset-modern/src/vite'
import { dark as darkVite } from '../../katlux-preset-dark/src/vite'
import { charts as chartsVite } from '../../katlux-block-charts/src/vite'
import { ecommerce as ecommerceVite } from '../../katlux-block-ecommerce/src/vite'

function invokeConfig(plugin: Plugin, userConfig: UserConfig, command: 'serve' | 'build' = 'build') {
	const hook = plugin.config as (cfg: UserConfig, env: { command: 'serve' | 'build'; mode: string }) => UserConfig
	return hook(userConfig, { command, mode: command === 'serve' ? 'development' : 'production' })
}

function invokeTransform(plugin: Plugin, code: string, id: string) {
	const hook = plugin.transform as (code: string, id: string) => { code: string; map: null } | null
	return hook(code, id)
}

describe('katlux Vite plugin', () => {
	let tempRoot: string

	beforeEach(() => {
		tempRoot = mkdtempSync(join(tmpdir(), 'katlux-vite-unit-'))
		mkdirSync(join(tempRoot, 'src'), { recursive: true })
		writeFileSync(join(tempRoot, 'package.json'), JSON.stringify({ name: 'test-app', type: 'module' }))
	})

	afterEach(() => {
		rmSync(tempRoot, { recursive: true, force: true })
	})

	it('wires aliases, server.fs.allow, SCSS mixin injection, and generates global dts', async () => {
		const plugins = katlux({
			presets: [modernVite(), darkVite()],
			blocks: [chartsVite(), ecommerceVite()]
		})
		expect(plugins).toHaveLength(3)
		const corePlugin = plugins[0]

		const resolved = invokeConfig(corePlugin, { root: tempRoot })
		const aliases = resolved.resolve?.alias as Array<{ find: string | RegExp; replacement: string }>
		expect(aliases.some((a) => a.find === '#toolkit')).toBe(true)
		expect(aliases.some((a) => a.find === '@katlux/toolkit/types')).toBe(true)
		expect(aliases.some((a) => a.find === '#block-charts')).toBe(true)
		expect(aliases.some((a) => a.find === '#block-ecommerce')).toBe(true)

		const allow = resolved.server?.fs?.allow || []
		expect(allow.some((dir) => dir.includes('katlux-toolkit'))).toBe(true)
		expect(allow.some((dir) => dir.includes('katlux-preset-modern'))).toBe(true)
		expect(allow.some((dir) => dir.includes('katlux-block-charts'))).toBe(true)

		// SCSS additionalData injects mixins into app files but skips default preset SCSS files
		const additionalData = resolved.css?.preprocessorOptions?.scss?.additionalData as (content: string, filename: string) => Promise<string>
		expect(typeof additionalData).toBe('function')
		const appScss = await additionalData('.box { color: red; }', join(tempRoot, 'src/App.vue'))
		expect(appScss).toContain('@use "')
		expect(appScss).toContain('mixins.scss')
		expect(appScss).toContain('.box { color: red; }')

		const defaultPresetScss = await additionalData('@mixin foo {}', '/repo/packages/katlux-toolkit/src/runtime/presets/default/assets/scss/mixins.scss')
		expect(defaultPresetScss).toBe('@mixin foo {}')

		// Generated global TypeScript declaration file
		const dtsFile = join(tempRoot, 'src/katlux-auto-imports.d.ts')
		expect(existsSync(dtsFile)).toBe(true)
		const dtsContent = readFileSync(dtsFile, 'utf-8')
		expect(dtsContent).toContain("declare module 'virtual:katlux/setup'")
		expect(dtsContent).toContain('GlobalComponents')
		expect(dtsContent).toContain('KButton:')
		expect(dtsContent).toContain('KBarChart:')
		expect(dtsContent).toContain('KProductList:')
		expect(dtsContent).toContain('const useKatluxPreset:')
		expect(dtsContent).toContain('const CFlatClientDataProvider:')
		expect(dtsContent).toContain('/// <reference types="@katlux/providers/global" />')
	})

	it('emits virtual:katlux/setup including base CSS, preset CSS, local presets, and optional globalComponents', () => {
		const localPresetDir = join(tempRoot, 'src/presets/acme')
		mkdirSync(join(localPresetDir, 'assets'), { recursive: true })
		mkdirSync(join(localPresetDir, 'components/KButton'), { recursive: true })
		writeFileSync(join(localPresetDir, 'assets/css-variables.css'), '[data-preset~="acme"] { --primary-500: #111; }')
		writeFileSync(join(localPresetDir, 'components/KButton/KButton.vue'), '<template><button>Acme</button></template>')

		const [corePlugin] = katlux({
			presets: [modernVite(), darkVite()],
			globalComponents: true
		})

		invokeConfig(corePlugin, { root: tempRoot })
		const resolveId = corePlugin.resolveId as (id: string) => string | null
		const load = corePlugin.load as (id: string) => string | null

		const resolvedId = resolveId('virtual:katlux/setup')
		expect(resolvedId).toBe('\0virtual:katlux/setup')

		const setupCode = load(resolvedId!)!
		expect(setupCode).toContain('presets/default/assets/scss/index.scss')
		expect(setupCode).toContain('katlux-preset-modern')
		expect(setupCode).toContain('katlux-preset-dark')
		expect(setupCode).toContain('src/presets/acme/assets/css-variables.css')
		expect(setupCode).toContain('registerPresetComponents("modern"')
		expect(setupCode).toContain('registerPresetComponents("dark"')
		expect(setupCode).toContain('registerPresetComponents("acme"')
		expect(setupCode).toContain('src/presets/acme/components/KButton/KButton.vue')
		expect(setupCode).toContain('__katlux_global_components')
	})

	it('auto-imports setup virtual module, composables, providers, and components with zero manual imports', () => {
		const [corePlugin, autoImportPre, componentsPost] = katlux({
			blocks: [chartsVite()]
		})
		invokeConfig(corePlugin, { root: tempRoot })
		const configResolved = corePlugin.configResolved as (cfg: ResolvedConfig) => void
		configResolved({ root: tempRoot, command: 'build' } as ResolvedConfig)

		// 1. Entry file transform injects virtual:katlux/setup
		const mainResult = invokeTransform(
			corePlugin,
			`import { createApp } from 'vue'\nimport { createKatlux } from '@katlux/toolkit/vue'\ncreateApp({}).use(createKatlux()).mount('#app')`,
			join(tempRoot, 'src/main.ts')
		)
		expect(mainResult?.code).toContain('import "virtual:katlux/setup";')

		// 2. Vue SFC <script setup> pre-transform injects provider & composable imports
		const sfcResult = invokeTransform(
			autoImportPre,
			`<script setup lang="ts">
const { activePreset } = useKatluxPreset()
const dp = new CFlatClientDataProvider({ data: [] })
const strat = ECacheStrategy.Memory
</script>
<template><KButton>Hi</KButton></template>`,
			join(tempRoot, 'src/App.vue')
		)
		expect(sfcResult?.code).toContain("import { useKatluxPreset } from ")
		expect(sfcResult?.code).toContain("import { CFlatClientDataProvider, ECacheStrategy } from \"@katlux/providers\"")

		// 3. Compiled Vue SFC post-transform replaces _resolveComponent for PascalCase & kebab-case
		const compiledResult = invokeTransform(
			componentsPost,
			`import { resolveComponent as _resolveComponent, openBlock as _openBlock, createBlock as _createBlock } from 'vue'
export function render() {
  const _component_KButton = _resolveComponent("KButton")
  const _component_k_bar_chart = _resolveComponent("k-bar-chart")
  return [_createBlock(_component_KButton), _createBlock(_component_k_bar_chart)]
}`,
			join(tempRoot, 'src/App.vue')
		)
		expect(compiledResult?.code).toContain('import __katlux_comp_KButton from ')
		expect(compiledResult?.code).toContain('import __katlux_comp_KBarChart from ')
		expect(compiledResult?.code).toContain('const _component_KButton = __katlux_comp_KButton')
		expect(compiledResult?.code).toContain('const _component_k_bar_chart = __katlux_comp_KBarChart')

		// 4. Internal @katlux/providers source files are never transformed
		const skipped = invokeTransform(
			autoImportPre,
			`export const x = new CFlatClientDataProvider()`,
			'/repo/packages/katlux-providers/services/foo.ts'
		)
		expect(skipped).toBeNull()
	})

	it('extracts unimported identifiers accurately without matching comments, strings, properties, or declarations', () => {
		const known = new Set(['useKatluxPreset', 'CFlatClientDataProvider', 'ECacheStrategy', 'useToast'])
		const code = `
			import { useToast } from './toast'
			// CFlatClientDataProvider in comment
			const str = "ECacheStrategy"
			const obj = { useKatluxPreset: true, ref: other.CFlatClientDataProvider }
			const real = ECacheStrategy.Memory
			const toast = useToast()
		`
		expect(extractUnimportedIdentifiers(code, known)).toEqual(['ECacheStrategy'])
		expect(kebabToPascal('k-bar-chart')).toBe('KBarChart')
		expect(kebabToPascal('k-product-list-item')).toBe('KProductListItem')
	})

	it('respects dts: false option and does not emit declaration file', () => {
		const [corePlugin] = katlux({ dts: false })
		invokeConfig(corePlugin, { root: tempRoot })
		expect(existsSync(join(tempRoot, 'src/katlux-auto-imports.d.ts'))).toBe(false)
	})

	it('matches dist/runtime when loaded from dist/ and src/runtime when loaded from src/ to prevent duplicate runtime chunks', () => {
		const fakePkg = join(tempRoot, 'fake-toolkit')
		mkdirSync(join(fakePkg, 'src/runtime'), { recursive: true })
		mkdirSync(join(fakePkg, 'dist/runtime'), { recursive: true })
		writeFileSync(join(fakePkg, 'package.json'), JSON.stringify({ name: '@katlux/toolkit' }))

		const fromDist = resolveToolkitPaths(pathToFileURL(join(fakePkg, 'dist/vite.mjs')).href)
		const fromSrc = resolveToolkitPaths(pathToFileURL(join(fakePkg, 'src/vite.ts')).href)

		expect(fromDist.runtimeDir).toBe(join(fakePkg, 'dist/runtime'))
		expect(fromSrc.runtimeDir).toBe(join(fakePkg, 'src/runtime'))
	})

	it('prefers .global.vue preset wrappers over sibling default .vue components in scanComponentsDir', () => {
		const compsDir = join(tempRoot, 'components', 'KDemoBlock')
		mkdirSync(compsDir, { recursive: true })
		writeFileSync(join(compsDir, 'KDemoBlock.vue'), '<template><div /></template>')
		writeFileSync(join(compsDir, 'KDemoBlock.global.vue'), '<template><div /></template>')

		const scanned = scanComponentsDir(join(tempRoot, 'components'))
		expect(scanned).toHaveLength(1)
		expect(scanned[0].name).toBe('KDemoBlock')
		expect(scanned[0].filePath.endsWith('KDemoBlock.global.vue')).toBe(true)
	})
})
