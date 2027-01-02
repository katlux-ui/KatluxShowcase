import { describe, it, expect, vi } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const registerPresetComponentsMock = vi.fn()
vi.mock('#toolkit/composables/usePresetComponent', () => ({
	registerPresetComponents: registerPresetComponentsMock
}))

describe('Katlux Preset Flat Suite (@katlux/preset-flat)', () => {
	it('registers flat preset via runtime plugin', async () => {
		registerPresetComponentsMock.mockClear()
		const { default: flatPlugin } = await import('../../src/runtime/plugin')
		;(flatPlugin as () => void)()
		expect(registerPresetComponentsMock).toHaveBeenCalledWith('flat', {})
	})

	it('defines valid [data-preset~="flat"] selector in css-variables.scss', () => {
		const scssPath = resolve(__dirname, '../../src/runtime/assets/scss/css-variables.scss')
		expect(existsSync(scssPath)).toBe(true)

		const content = readFileSync(scssPath, 'utf8')
		expect(content).toContain('[data-preset~="flat"]')
	})

	it('defines zero drop-shadow tokens and core color variables', () => {
		const scssPath = resolve(__dirname, '../../src/runtime/assets/scss/css-variables.scss')
		const content = readFileSync(scssPath, 'utf8')

		expect(content).toContain('--shadow-sm: none;')
		expect(content).toContain('--shadow-md: none;')
		expect(content).toContain('--shadow-lg: none;')
		expect(content).toContain('--primary-500')
		expect(content).toContain('--accent-500')
		expect(content).toContain('--background-color')
		expect(content).toContain('--border-color-light')
	})
})
