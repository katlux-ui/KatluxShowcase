import { describe, it, expect, vi } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const registerPresetComponentsMock = vi.fn()
vi.mock('#toolkit/composables/usePresetComponent', () => ({
	registerPresetComponents: registerPresetComponentsMock
}))

describe('Katlux Preset Glassmorphic Suite (@katlux/preset-glassmorphic)', () => {
	it('registers glassmorphic preset and KTabs override via runtime plugin', async () => {
		registerPresetComponentsMock.mockClear()
		const { default: glassPlugin } = await import('../../src/runtime/plugin')
		;(glassPlugin as () => void)()
		expect(registerPresetComponentsMock).toHaveBeenCalledWith(
			'glassmorphic',
			expect.objectContaining({
				'./components/KTabs/KTabs.vue': expect.any(Function)
			})
		)
	})

	it('defines valid [data-preset~="glassmorphic"] selector in css-variables.scss', () => {
		const scssPath = resolve(__dirname, '../../src/runtime/assets/scss/css-variables.scss')
		expect(existsSync(scssPath)).toBe(true)

		const content = readFileSync(scssPath, 'utf8')
		expect(content).toContain('[data-preset~="glassmorphic"]')
	})

	it('defines translucent glass tokens without double-diluting panel opacity or global selector overrides', () => {
		const varsPath = resolve(__dirname, '../../src/runtime/assets/scss/css-variables.scss')
		const indexPath = resolve(__dirname, '../../src/runtime/assets/scss/index.scss')
		const varsContent = readFileSync(varsPath, 'utf8')
		const indexContent = readFileSync(indexPath, 'utf8')

		expect(varsContent).toContain('--panel-bg-default: #ffffff;')
		expect(varsContent).toContain('--panel-bg-opacity: 0.65;')
		expect(varsContent).toContain('--panel-blur: 16px;')
		expect(varsContent).toContain('--panel-backdrop-filter: blur(16px) saturate(180%);')
		expect(indexContent.trim()).toBe("@use './css-variables.scss';")
	})
})
