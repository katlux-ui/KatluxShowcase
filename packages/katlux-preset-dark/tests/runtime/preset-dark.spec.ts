import { describe, it, expect, vi } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const registerPresetComponentsMock = vi.fn()
vi.mock('#toolkit/composables/usePresetComponent', () => ({
	registerPresetComponents: registerPresetComponentsMock
}))

describe('Katlux Preset Dark Suite (@katlux/preset-dark)', () => {
	it('registers dark preset via runtime plugin', async () => {
		registerPresetComponentsMock.mockClear()
		const { default: darkPlugin } = await import('../../src/runtime/plugin')
		;(darkPlugin as () => void)()
		expect(registerPresetComponentsMock).toHaveBeenCalledWith('dark', {})
	})
	it('defines valid [data-preset~="dark"] selector in css-variables.scss', () => {
		const scssPath = resolve(__dirname, '../../src/runtime/assets/scss/css-variables.scss')
		expect(existsSync(scssPath)).toBe(true)

		const content = readFileSync(scssPath, 'utf8')
		expect(content).toContain('[data-preset~="dark"]')
	})

	it('includes core color tokens and dark palette variables', () => {
		const scssPath = resolve(__dirname, '../../src/runtime/assets/scss/css-variables.scss')
		const content = readFileSync(scssPath, 'utf8')

		// Semantic colors
		expect(content).toContain('--primary-500')
		expect(content).toContain('--accent-500')
		expect(content).toContain('--background-color')
		expect(content).toContain('--font-color-primary')
		expect(content).toContain('--border-color-light')
		expect(content).toContain('--success-color')
		expect(content).toContain('--error-color')
		expect(content).toContain('--warning-color')
		expect(content).toContain('--info-color')

		// Dark mode specific adjustments
		expect(content).toContain('--table-header-bg')
		expect(content).toContain('--table-row-selected')
		expect(content).toContain('--modal-overlay-bg')
	})

	it('avoids overriding structural geometry, spacing, and typography tokens so stacked presets keep their shape', () => {
		const scssPath = resolve(__dirname, '../../src/runtime/assets/scss/css-variables.scss')
		const content = readFileSync(scssPath, 'utf8')

		expect(content).not.toContain('--gap-sm:')
		expect(content).not.toContain('--border-radius-md:')
		expect(content).not.toContain('--font-family:')
		expect(content).not.toContain('--button-border-radius:')
		expect(content).not.toContain('--input-border-radius:')
		expect(content).not.toContain('--input-height:')
		expect(content).not.toContain('--layout-header-height:')
		expect(content).not.toContain('--layout-sidebar-width:')
	})

	it('exports valid CSS build artifact', () => {
		const distCssPath = resolve(__dirname, '../../dist/runtime/assets/scss/index.css')
		if (existsSync(distCssPath)) {
			const css = readFileSync(distCssPath, 'utf8')
			expect(css).toContain('[data-preset~=dark]')
			expect(css).toContain('--primary-500')
		}
	})
})
