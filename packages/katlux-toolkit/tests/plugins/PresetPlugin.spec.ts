import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref, reactive, nextTick } from 'vue'
import { setKatluxBridge, resetStandaloneKatluxState } from '#toolkit/composables/useKatluxContext'

const mockState = ref<string | string[]>('custom')
const mockAppConfig = reactive({ katluxToolkit: { activePreset: 'default' as string | string[] } })
const mockUseHead = vi.fn()
const mockProvide = vi.fn()
const mockRunWithContext = vi.fn((fn: () => void) => fn())

vi.mock('#app', () => ({
	defineNuxtPlugin: (fn: (app: any) => void) => fn,
	useHead: (...args: any[]) => mockUseHead(...args),
	useAppConfig: () => mockAppConfig,
	useRuntimeConfig: () => ({ public: {} }),
	useState: (_key: string, init: () => any) => {
		init()
		return mockState
	},
	useCookie: () => ref(null)
}))

describe('PresetPlugin branch coverage', () => {
	beforeEach(() => {
		mockState.value = 'custom'
		mockAppConfig.katluxToolkit.activePreset = 'default'
		mockUseHead.mockClear()
		mockProvide.mockClear()
		mockRunWithContext.mockClear()
		setKatluxBridge(null)
		resetStandaloneKatluxState()
	})

	afterEach(() => {
		setKatluxBridge(null)
		resetStandaloneKatluxState()
	})

	it('initializes presetResolver, useHead, and syncs activePresetState & appConfig watches', async () => {
		const { default: plugin } = await import('../../src/runtime/plugins/PresetPlugin')
		const nuxtApp = { provide: mockProvide, runWithContext: mockRunWithContext }
		;(plugin as any)(nuxtApp)

		expect(mockProvide).toHaveBeenCalledWith('presetResolver', expect.any(Object))
		expect(mockUseHead).toHaveBeenCalledTimes(1)
		expect(mockAppConfig.katluxToolkit.activePreset).toBe('custom')

		// Update activePresetState with array
		mockState.value = ['dark', 'custom']
		await nextTick()
		expect(mockAppConfig.katluxToolkit.activePreset).toEqual(['dark', 'custom'])

		// Update appConfig.katluxToolkit.activePreset
		mockAppConfig.katluxToolkit.activePreset = 'ocean'
		await nextTick()
		expect(mockState.value).toBe('ocean')

		// Empty preset
		mockState.value = ''
		await nextTick()
	})
})
