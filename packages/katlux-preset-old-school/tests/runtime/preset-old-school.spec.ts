import { describe, it, expect, vi } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const registerPresetComponentsMock = vi.fn()
vi.mock('#toolkit/composables/usePresetComponent', () => ({
	registerPresetComponents: registerPresetComponentsMock
}))

describe('Katlux Preset Old-School Suite (@katlux/preset-old-school)', () => {
	it('registers old-school preset with KTabs and KModal overrides via runtime plugin', async () => {
		registerPresetComponentsMock.mockClear()
		const { default: oldSchoolPlugin } = await import('../../src/runtime/plugin')
		;(oldSchoolPlugin as () => void)()
		expect(registerPresetComponentsMock).toHaveBeenCalledWith(
			'old-school',
			expect.objectContaining({
				'./components/KTabs/KTabs.vue': expect.any(Function),
				'./components/KModal/KModal.vue': expect.any(Function)
			})
		)
	})

	it('defines valid [data-preset~="old-school"] selector in css-variables.scss', () => {
		const scssPath = resolve(__dirname, '../../src/runtime/assets/scss/css-variables.scss')
		expect(existsSync(scssPath)).toBe(true)

		const content = readFileSync(scssPath, 'utf8')
		expect(content).toContain('[data-preset~="old-school"]')
	})

	it('defines square corners, battleship gray surfaces, and beveled tokens without global selector overrides', () => {
		const varsPath = resolve(__dirname, '../../src/runtime/assets/scss/css-variables.scss')
		const indexPath = resolve(__dirname, '../../src/runtime/assets/scss/index.scss')
		const varsContent = readFileSync(varsPath, 'utf8')
		const indexContent = readFileSync(indexPath, 'utf8')

		expect(varsContent).toContain('--border-radius: 0px;')
		expect(varsContent).toContain('#c0c0c0')
		expect(varsContent).toContain('--button-border-width: 2px;')
		expect(varsContent).toContain('--button-active-transform: translate(1px, 1px);')
		expect(varsContent).toContain('--panel-header-bg: linear-gradient(90deg, var(--primary-500), #1084d0);')
		expect(indexContent.trim()).toBe("@use './css-variables.scss';")
	})
})
