import { describe, it, expect } from 'vitest'
import { setTestServerRoot } from '@katlux/mcp-core'
import { handleCreatePreset } from '../src/tools/createPreset.js'
import { handleScaffoldPresetComponent } from '../src/tools/scaffoldPresetComponent.js'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

describe('Katlux MCP Tools — Presets', () => {
	describe('katlux_create_preset', () => {
		it('scaffolds a preset with base preset cascade snippet via MCP tool', () => {
			const testDir = mkdtempSync(join(tmpdir(), 'katlux-mcp-preset-'))
			setTestServerRoot(testDir)
			setTestServerRoot(testDir)
			try {
				const res = handleCreatePreset({
					name: 'test-cyber',
					base: 'modern',
					cwd: testDir
				})
				expect(res.isError).toBeUndefined()
				const payload = JSON.parse(res.content[0].text)
				expect(payload.presetName).toBe('test-cyber')
				expect(payload.basePreset).toBe('modern')
				expect(payload.configSnippet).toContain("activePreset: ['test-cyber', 'modern']")
			} finally {
				setTestServerRoot(process.cwd())
				rmSync(testDir, { recursive: true, force: true })
			}
		})

		it('returns error result for invalid preset names', () => {
			const res = handleCreatePreset({
				name: 'Invalid Name'
			})
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('Failed to scaffold preset')
		})

		it('rejects arbitrary cwd target paths outside workspace root with security error', () => {
			const res = handleCreatePreset({
				name: 'malicious-preset',
				cwd: '/etc'
			})
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('Security Error')
		})

		it('supports previewOnly mode without touching disk', () => {
			const res = handleCreatePreset({
				name: 'preview-theme',
				previewOnly: true
			})
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.status).toBe('preview')
			expect(payload.cssVarsContent).toContain('[data-preset~="preview-theme"]')
			expect(payload.configSnippet).toContain("activePreset: 'preview-theme'")
		})

		it('supports explicit targetDir override for custom architectures', () => {
			const testDir = mkdtempSync(join(tmpdir(), 'katlux-custom-preset-'))
			setTestServerRoot(testDir)
			try {
				const res = handleCreatePreset({
					name: 'layer-theme',
					targetDir: join(testDir, 'layers/theme/presets/layer-theme'),
					cwd: testDir
				})
				expect(res.isError).toBeUndefined()
				const payload = JSON.parse(res.content[0].text)
				expect(payload.status).toBe('created')
				expect(payload.targetDir).toBe(join(testDir, 'layers/theme/presets/layer-theme'))
			} finally {
				setTestServerRoot(process.cwd())
				rmSync(testDir, { recursive: true, force: true })
			}
		})

		it('does not modify package.json by default when addScripts is omitted (DEBT-038)', () => {
			const testDir = mkdtempSync(join(tmpdir(), 'katlux-no-pkg-touch-'))
			setTestServerRoot(testDir)
			try {
				const pkgPath = join(testDir, 'package.json')
				const originalPkg = '{\n    "name": "consumer-app",\n    "scripts": {\n        "dev": "nuxt dev"\n    }\n}\n'
				writeFileSync(pkgPath, originalPkg, 'utf-8')

				const res = handleCreatePreset({
					name: 'safe-theme',
					cwd: testDir
				})
				expect(res.isError).toBeUndefined()
				const payload = JSON.parse(res.content[0].text)
				expect(payload.status).toBe('created')
				expect(payload.packageJsonUpdated).toBe(false)
				expect(readFileSync(pkgPath, 'utf-8')).toBe(originalPkg)
			} finally {
				setTestServerRoot(process.cwd())
				rmSync(testDir, { recursive: true, force: true })
			}
		})

		it('injects cross-platform script and preserves indentation/EOL when addScripts is true (DEBT-038)', () => {
			const testDir = mkdtempSync(join(tmpdir(), 'katlux-pkg-indent-'))
			setTestServerRoot(testDir)
			try {
				const pkgPath = join(testDir, 'package.json')
				const originalPkg = '{\r\n\t"name": "tab-crlf-app",\r\n\t"scripts": {\r\n\t\t"dev": "nuxt dev"\r\n\t}\r\n}\r\n'
				writeFileSync(pkgPath, originalPkg, 'utf-8')

				const res = handleCreatePreset({
					name: 'tab-theme',
					cwd: testDir,
					addScripts: true
				})
				expect(res.isError).toBeUndefined()
				const payload = JSON.parse(res.content[0].text)
				expect(payload.packageJsonUpdated).toBe(true)

				const updated = readFileSync(pkgPath, 'utf-8')
				expect(updated).toContain('\r\n\t"scripts": {\r\n\t\t')
				expect(updated.endsWith('\r\n')).toBe(true)
				const parsed = JSON.parse(updated)
				expect(parsed.scripts['ai:check']).toBe('vue-tsc --noEmit --pretty false')
				expect(updated).not.toContain('grep')
				expect(updated).not.toContain('head -n')
			} finally {
				setTestServerRoot(process.cwd())
				rmSync(testDir, { recursive: true, force: true })
			}
		})
	})

	describe('katlux_scaffold_preset_component', () => {
		it('generates component preview snippet without disk write', () => {
			const res = handleScaffoldPresetComponent({
				component: 'KButton',
				presetName: 'my-preset'
			})
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('<template lang="pug">')
			expect(res.content[0].text).toContain('KBaseLink.KButton')
		})

		it('scaffolds component into explicit targetPresetDir when specified', () => {
			const testDir = mkdtempSync(join(tmpdir(), 'katlux-comp-preset-'))
			setTestServerRoot(testDir)
			try {
				const presetRes = handleCreatePreset({
					name: 'custom-preset',
					targetDir: join(testDir, 'custom-presets/custom-theme'),
					cwd: testDir
				})
				expect(presetRes.isError).toBeUndefined()

				const compRes = handleScaffoldPresetComponent({
					component: 'KButton',
					presetName: 'custom-preset',
					targetPresetDir: join(testDir, 'custom-presets/custom-theme'),
					writeToDisk: true,
					cwd: testDir
				})
				expect(compRes.isError).toBeUndefined()
				const payload = JSON.parse(compRes.content[0].text)
				expect(payload.status).toBe('created')
				expect(payload.content).toContain('KBaseLink.KButton')
			} finally {
				setTestServerRoot(process.cwd())
				rmSync(testDir, { recursive: true, force: true })
			}
		})

		it('returns vueConfigSnippet for standalone Vue 3 createKatlux() registration', () => {
			const res = handleCreatePreset({
				name: 'vue-brand',
				base: 'modern',
				previewOnly: true
			})
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.vueConfigSnippet).toContain('createKatlux(')
			expect(payload.vueConfigSnippet).toContain("activePreset: ['vue-brand', 'modern']")
		})

		it('discovers src/presets/<name> for standalone Vue 3 + Vite projects', () => {
			const testDir = mkdtempSync(join(tmpdir(), 'katlux-vite-preset-'))
			setTestServerRoot(testDir)
			try {
				const presetRes = handleCreatePreset({
					name: 'vite-theme',
					targetDir: join(testDir, 'src/presets/vite-theme'),
					cwd: testDir
				})
				expect(presetRes.isError).toBeUndefined()

				const compRes = handleScaffoldPresetComponent({
					component: 'KButton',
					presetName: 'vite-theme',
					writeToDisk: true,
					cwd: testDir
				})
				expect(compRes.isError).toBeUndefined()
				const payload = JSON.parse(compRes.content[0].text)
				expect(payload.status).toBe('created')
				expect(payload.targetPath).toContain('src/presets/vite-theme/components/KButton/KButton.vue')
				expect(payload.content).toContain('KBaseLink.KButton')
			} finally {
				setTestServerRoot(process.cwd())
				rmSync(testDir, { recursive: true, force: true })
			}
		})

		it('rejects arbitrary cwd target paths outside workspace root with security error', () => {
			const res = handleScaffoldPresetComponent({
				component: 'KButton',
				presetName: 'my-preset',
				writeToDisk: true,
				cwd: '/etc'
			})
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('Security Error')
		})
	})
})

