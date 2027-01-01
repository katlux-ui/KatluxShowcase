import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import * as appMock from '#app'
import { setKatluxBridge, resetStandaloneKatluxState } from '#toolkit/composables/useKatluxContext'
import {
	usePresetComponent,
	registerPresetComponents,
	clearPresetComponentCache
} from '#toolkit/composables/usePresetComponent'

describe('usePresetComponent', () => {
	const DefaultButton = defineComponent({
		name: 'DefaultButton',
		render() {
			return h('button', 'default')
		}
	})

	const CustomSyncButton = defineComponent({
		name: 'CustomSyncButton',
		render() {
			return h('button', 'custom-sync')
		}
	})

	const CustomAsyncButton = defineComponent({
		name: 'CustomAsyncButton',
		render() {
			return h('button', 'custom-async')
		}
	})

	beforeEach(() => {
		clearPresetComponentCache()
		setKatluxBridge(null)
		resetStandaloneKatluxState()
		vi.restoreAllMocks()
		setKatluxBridge({
			useAppConfig: () => appMock.useAppConfig() as any,
			useState: ((key?: string, init?: () => any) => appMock.useState(key || '', init)) as any
		})
	})

	it('returns defaultComponent immediately when activePreset is default', () => {
		vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
			katluxToolkit: {
				activePreset: ['default']
			}
		} as any)

		const comp = usePresetComponent('KButton', DefaultButton)
		expect(comp.value).toBe(DefaultButton)
	})

	it('returns defaultComponent when activePreset is empty or undefined', () => {
		vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
			katluxToolkit: {
				activePreset: []
			}
		} as any)

		const comp = usePresetComponent('KButton', DefaultButton)
		expect(comp.value).toBe(DefaultButton)
	})

	it('resolves synchronous preset component directly without defineAsyncComponent wrapper', () => {
		vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
			katluxToolkit: {
				activePreset: ['tenantAcme', 'default']
			}
		} as any)

		registerPresetComponents('tenantAcme', {
			'./components/KButton/KButton.vue': CustomSyncButton
		})

		const comp = usePresetComponent('KButton', DefaultButton)
		expect(comp.value).toBe(CustomSyncButton)
	})

	it('resolves async loader preset component and caches the wrapper instance', () => {
		vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
			katluxToolkit: {
				activePreset: ['tenantAsync', 'default']
			}
		} as any)

		const loader = vi.fn().mockResolvedValue({ default: CustomAsyncButton })
		registerPresetComponents('tenantAsync', {
			'./components/KButton/KButton.vue': loader
		})

		const comp1 = usePresetComponent('KButton', DefaultButton)
		const comp2 = usePresetComponent('KButton', DefaultButton)

		expect(comp1.value).toBeDefined()
		// Cached defineAsyncComponent instance must be identical
		expect(comp1.value).toBe(comp2.value)
	})

	it('resolves according to preset cascade order', () => {
		vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
			katluxToolkit: {
				activePreset: ['tenantCustom', 'modern', 'default']
			}
		} as any)

		const ModernButton = defineComponent({
			name: 'ModernButton',
			render: () => h('button', 'modern')
		})

		// tenantCustom does not have KButton, but modern does
		registerPresetComponents('tenantCustom', {})
		registerPresetComponents('modern', {
			'./components/KButton/KButton.vue': ModernButton
		})

		const comp = usePresetComponent('KButton', DefaultButton)
		expect(comp.value).toBe(ModernButton)
	})

	it('falls back to defaultComponent if no active preset provides the component', () => {
		vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
			katluxToolkit: {
				activePreset: ['customTheme', 'default']
			}
		} as any)

		registerPresetComponents('customTheme', {
			'./components/KOther/KOther.vue': CustomSyncButton
		})

		const comp = usePresetComponent('KButton', DefaultButton)
		expect(comp.value).toBe(DefaultButton)
	})
})
