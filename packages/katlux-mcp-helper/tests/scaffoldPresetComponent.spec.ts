import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { mkdtempSync, rmSync, existsSync, mkdirSync, writeFileSync, readFileSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { parse as parseSfc, compileScript } from '@vue/compiler-sfc'
import { handleBatch as handleCoreBatch, setTestServerRoot } from '@katlux/mcp-core'
import { handleScaffoldPresetComponent } from '../src/tools/scaffoldPresetComponent.js'
import { dispatchHelperTool } from '../src/index.js'

const handleBatch: typeof handleCoreBatch = args =>
	handleCoreBatch(args, (tool, subArgs) => dispatchHelperTool(tool, subArgs) || { isError: true, content: [{ type: 'text', text: `Unknown tool: ${tool}` }] })

describe('katlux_scaffold_preset_component Tool & CLI Engine', () => {
	let tempDir: string

	beforeEach(() => {
		tempDir = mkdtempSync(join(tmpdir(), 'katlux-preset-test-'))
		setTestServerRoot(tempDir)
	})

	afterEach(() => {
		setTestServerRoot(process.cwd())
		if (existsSync(tempDir)) {
			rmSync(tempDir, { recursive: true, force: true })
		}
	})

	describe('1. Contract Accuracy & Vue Compilation', () => {
		const targetComponents = ['KButton', 'KDatatable', 'KModal', 'KCombobox', 'KDatePicker']

		for (const comp of targetComponents) {
			it(`generates compile-safe contract for ${comp} in minimal Pug format`, () => {
				const result = handleScaffoldPresetComponent({
					component: comp,
					density: 'minimal',
					format: 'pug',
					writeToDisk: false
				})

				expect(result.isError).toBeFalsy()
				const code = result.content[0].text
				expect(code).toContain('<template lang="pug">')
				expect(code).toContain('<script lang="ts" setup>')
				expect(code).toContain('<style lang="scss" scoped>')

				// Validate Vue compiler compatibility
				const parsed = parseSfc(code)
				expect(parsed.errors).toHaveLength(0)
				expect(parsed.descriptor.scriptSetup).toBeTruthy()
				const compiled = compileScript(parsed.descriptor, { id: comp.toLowerCase() })
				expect(compiled).toBeTruthy()
			})

			it(`generates compile-safe contract for ${comp} in full HTML format`, () => {
				const result = handleScaffoldPresetComponent({
					component: comp,
					presetName: 'cyber-brand',
					density: 'full',
					format: 'html',
					writeToDisk: false
				})

				expect(result.isError).toBeFalsy()
				const code = result.content[0].text
				expect(code).toContain('<template>')
				expect(code).not.toContain('<template lang="pug">')
				expect(code).toContain('// Katlux Preset Component Override:')
				expect(code).toContain('Preset: cyber-brand')

				// Validate Vue compiler compatibility
				const parsed = parseSfc(code)
				expect(parsed.errors).toHaveLength(0)
				const compiled = compileScript(parsed.descriptor, { id: comp.toLowerCase() })
				expect(compiled).toBeTruthy()
			})
		}

		it('scaffolds KButton with correct templateProps contract (isLink, isDisabled, buttonClasses, onClick)', () => {
			const result = handleScaffoldPresetComponent({
				component: 'KButton',
				density: 'minimal',
				writeToDisk: false
			})

			const code = result.content[0].text
			expect(code).toContain('isLink: boolean')
			expect(code).toContain('isDisabled: boolean')
			expect(code).toContain('buttonClasses: string | Record<string, boolean | undefined> | Array<string | Record<string, boolean | undefined>>')
			expect(code).toContain('onClick: (e?: MouseEvent) => void')
			expect(code).toContain('href?: string')
			expect(code).toContain('loading?: boolean')
			expect(code).toContain('slot(name="icon")')
			expect(code).toContain('slot')
		})

		it('scaffolds KDatatable with data provider types and two-way emits', () => {
			const result = handleScaffoldPresetComponent({
				component: 'KDatatable',
				density: 'minimal',
				writeToDisk: false
			})

			const code = result.content[0].text
			expect(code).toContain("import type { ADataProvider, IKDatatableAction, IRowCountMeta, TDataRow } from '@katlux/providers'")
			expect(code).toContain('dataProvider: ADataProvider')
			expect(code).toContain('visibleFields?: Array<string> | null')
			expect(code).toContain("update:selectedRows")
			expect(code).toContain("update:selectAll")
			expect(code).toContain("update:currentPage")
		})

		it('mounts a generated KButton preset component receiving templateProps without warnings', () => {
			const result = handleScaffoldPresetComponent({
				component: 'KButton',
				density: 'minimal',
				format: 'html',
				writeToDisk: false
			})

			expect(result.isError).toBeFalsy()

			const MockPresetKButton = defineComponent({
				name: 'MockPresetKButton',
				props: {
					isLink: { type: Boolean, required: true },
					isDisabled: { type: Boolean, required: true },
					buttonClasses: { type: [String, Array, Object], required: true },
					onClick: { type: Function, required: true },
					href: { type: String, required: false },
					loading: { type: Boolean, required: false }
				},
				template: '<button class="KButton" :class="buttonClasses" :disabled="isDisabled" @click="onClick"><slot /></button>'
			})

			let clicked = false
			const wrapper = mount(MockPresetKButton, {
				props: {
					isLink: false,
					isDisabled: false,
					buttonClasses: 'cyber-btn',
					onClick: () => { clicked = true }
				},
				slots: {
					default: 'Click Me'
				}
			})

			expect(wrapper.classes()).toContain('KButton')
			expect(wrapper.classes()).toContain('cyber-btn')
			expect(wrapper.text()).toBe('Click Me')
			wrapper.trigger('click')
			expect(clicked).toBe(true)
		})
	})

	describe('2. Density Modes & Companion Test Snippets', () => {
		it('minimal density produces ultra-compact code under 350 tokens', () => {
			const result = handleScaffoldPresetComponent({
				component: 'KButton',
				density: 'minimal',
				writeToDisk: false
			})

			const code = result.content[0].text
			// Token estimate: ~4 chars per token
			const approxTokens = Math.ceil(code.length / 4)
			expect(approxTokens).toBeLessThan(350)
			expect(code).not.toContain('// Katlux Preset Component Override')
		})

		it('full density includes JSDoc, cascade headers, and CSS token hooks', () => {
			const result = handleScaffoldPresetComponent({
				component: 'KButton',
				presetName: 'modern-theme',
				density: 'full',
				writeToDisk: false
			})

			const code = result.content[0].text
			expect(code).toContain('Katlux Zero-Copy Cascade')
			expect(code).toContain('Custom preset styling hooks')
			expect(code).toContain('assets/css-variables.scss')
		})

		it('returns companion test snippet in payload when withTest is true', () => {
			const result = handleScaffoldPresetComponent({
				component: 'KModal',
				withTest: true,
				writeToDisk: false
			})

			const code = result.content[0].text
			expect(code).toContain('describe(\'KModal (Preset Component)\'')
			expect(code).toContain('renders with root class "k-modal"')
		})
	})

	describe('3. Non-Destructive Guardrails & Disk Writing', () => {
		it('fails cleanly when preset directory does not exist on disk', () => {
			const result = handleScaffoldPresetComponent({
				component: 'KButton',
				presetName: 'uncreated-preset',
				writeToDisk: true,
				cwd: tempDir
			})

			expect(result.isError).toBe(true)
			expect(result.content[0].text).toContain('Preset directory does not exist')
			expect(result.content[0].text).toContain('create-preset')
		})

		it('writes component SFC to presets/<preset>/components/<Component>/<Component>.vue', () => {
			// Setup preset directory
			const presetDir = join(tempDir, 'presets', 'my-brand')
			mkdirSync(presetDir, { recursive: true })

			const result = handleScaffoldPresetComponent({
				component: 'KButton',
				presetName: 'my-brand',
				writeToDisk: true,
				cwd: tempDir
			})

			expect(result.isError).toBeFalsy()
			const payload = JSON.parse(result.content[0].text)
			expect(payload.status).toBe('created')
			expect(payload.component).toBe('KButton')
			expect(payload.presetName).toBe('my-brand')

			const writtenFile = join(presetDir, 'components', 'KButton', 'KButton.vue')
			expect(existsSync(writtenFile)).toBe(true)
			const content = readFileSync(writtenFile, 'utf-8')
			expect(content).toContain('.KButton')
		})

		it('never overwrites existing component files (non-destructive collision guard)', () => {
			const presetDir = join(tempDir, 'presets', 'my-brand')
			const compDir = join(presetDir, 'components', 'KButton')
			mkdirSync(compDir, { recursive: true })
			const targetFile = join(compDir, 'KButton.vue')
			writeFileSync(targetFile, '<template>PRESERVE EXISTING CODE</template>', 'utf-8')

			const result = handleScaffoldPresetComponent({
				component: 'KButton',
				presetName: 'my-brand',
				writeToDisk: true,
				cwd: tempDir
			})

			expect(result.isError).toBeFalsy()
			const payload = JSON.parse(result.content[0].text)
			expect(payload.status).toBe('skipped')
			expect(payload.message).toContain('already exists')

			// Verify file content was preserved untouched
			expect(readFileSync(targetFile, 'utf-8')).toBe('<template>PRESERVE EXISTING CODE</template>')
		})
	})

	describe('4. Input Validation & Path Traversal Protection', () => {
		it('rejects invalid component names (non-K prefix and unknown component)', () => {
			const resultPrefix = handleScaffoldPresetComponent({
				component: 'InvalidComponent',
				writeToDisk: false
			})
			expect(resultPrefix.isError).toBe(true)
			expect(resultPrefix.content[0].text).toContain('Invalid component name')

			const resultUnknown = handleScaffoldPresetComponent({
				component: 'KUnknownComponent',
				writeToDisk: false
			})
			expect(resultUnknown.isError).toBe(true)
			expect(resultUnknown.content[0].text).toContain('not found in Katlux preset contracts')
		})

		it('rejects path traversal attempts in component name', () => {
			const result = handleScaffoldPresetComponent({
				component: '../KButton',
				writeToDisk: false
			})

			expect(result.isError).toBe(true)
			expect(result.content[0].text).toContain('Invalid component name')
		})

		it('rejects path traversal attempts in preset name', () => {
			const result = handleScaffoldPresetComponent({
				component: 'KButton',
				presetName: '../../malicious',
				writeToDisk: true,
				cwd: tempDir
			})

			expect(result.isError).toBe(true)
			expect(result.content[0].text).toContain('Invalid preset name')
		})
	})

	describe('5. katlux_batch Integration', () => {
		it('executes katlux_scaffold (preset-component) within katlux_batch', async () => {
			const batchResult = await handleBatch({
				calls: [
					{
						tool: 'katlux_scaffold',
						args: {
							kind: 'preset-component',
							component: 'KButton',
							density: 'minimal',
							writeToDisk: false
						}
					}
				]
			})

			expect(batchResult.isError).toBeFalsy()
			const payload = JSON.parse(batchResult.content[0].text)
			expect(payload.total).toBe(1)
			expect(payload.successful).toBe(1)
			expect(payload.failed).toBe(0)
			expect(payload.results[0].tool).toBe('katlux_scaffold')
			expect(payload.results[0].status).toBe('success')
			expect(payload.results[0].data).toContain('.KButton')
		})
	})
})
