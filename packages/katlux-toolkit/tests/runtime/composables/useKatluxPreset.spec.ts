import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, h, nextTick, reactive, ref } from 'vue'
import { mount } from '@vue/test-utils'
import {
	KATLUX_CONTEXT_KEY,
	formatPresetAttribute,
	getOrderedPresetStack,
	provideKatluxContext,
	resetStandaloneKatluxState,
	setKatluxBridge,
	syncPresetCascadeStyles,
	useKatluxRuntimeContext
} from '#toolkit/composables/useKatluxContext'
import { useKatluxPreset } from '#toolkit/composables/useKatluxPreset'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { usePresetComponent, clearPresetComponentCache } from '#toolkit/composables/usePresetComponent'
import { builtInLocales } from '#toolkit/composables/locales'
import { PresetResolver } from '#toolkit/utils/PresetResolver'

describe('useKatluxRuntimeContext & useKatluxPreset', () => {
	const origUseAppConfig = (globalThis as any).useAppConfig
	const origUseState = (globalThis as any).useState
	const origUseNuxtApp = (globalThis as any).useNuxtApp
	const origUseCookie = (globalThis as any).useCookie

	beforeEach(() => {
		setKatluxBridge(null)
		resetStandaloneKatluxState()
		clearPresetComponentCache()
		delete (globalThis as any).useAppConfig
		delete (globalThis as any).useState
		delete (globalThis as any).useNuxtApp
		delete (globalThis as any).useCookie
		document.documentElement.removeAttribute('data-preset')
		document.cookie = 'katlux-active-preset=; path=/; max-age=0'
	})

	afterEach(() => {
		setKatluxBridge(null)
		resetStandaloneKatluxState()
		clearPresetComponentCache()
		if (origUseAppConfig !== undefined) (globalThis as any).useAppConfig = origUseAppConfig
		else delete (globalThis as any).useAppConfig
		if (origUseState !== undefined) (globalThis as any).useState = origUseState
		else delete (globalThis as any).useState
		if (origUseNuxtApp !== undefined) (globalThis as any).useNuxtApp = origUseNuxtApp
		else delete (globalThis as any).useNuxtApp
		if (origUseCookie !== undefined) (globalThis as any).useCookie = origUseCookie
		else delete (globalThis as any).useCookie
		document.documentElement.removeAttribute('data-preset')
		document.cookie = 'katlux-active-preset=; path=/; max-age=0'
	})

	describe('formatPresetAttribute', () => {
		it('always includes default and deduplicates preset stack entries', () => {
			expect(formatPresetAttribute(undefined)).toBe('default')
			expect(formatPresetAttribute('modern')).toBe('default modern')
			expect(formatPresetAttribute(['modern', 'dark', 'modern', ''])).toBe('default modern dark')
		})
	})

	describe('getOrderedPresetStack & syncPresetCascadeStyles', () => {
		afterEach(() => {
			document.getElementById('katlux-preset-cascade')?.remove()
			document.querySelectorAll('style[data-test-preset-sheet]').forEach((el) => el.remove())
		})

		it('orders presets from lowest to highest priority with default always first', () => {
			expect(getOrderedPresetStack(undefined)).toEqual(['default'])
			expect(getOrderedPresetStack('dark')).toEqual(['default', 'dark'])
			expect(getOrderedPresetStack(['dark', 'flat'])).toEqual(['default', 'flat', 'dark'])
			expect(getOrderedPresetStack(['flat', 'dark'])).toEqual(['default', 'dark', 'flat'])
			expect(getOrderedPresetStack(['dark', 'default', 'flat', 'dark'])).toEqual(['default', 'flat', 'dark'])
		})

		it('re-emits stacked preset rules in reverse stack order with boosted specificity', () => {
			const darkStyle = document.createElement('style')
			darkStyle.setAttribute('data-test-preset-sheet', 'dark')
			darkStyle.textContent = '[data-preset~="dark"] { --background-color: #0b0f19; --font-color-primary: #f8fafc; }'
			document.head.appendChild(darkStyle)

			const flatStyle = document.createElement('style')
			flatStyle.setAttribute('data-test-preset-sheet', 'flat')
			flatStyle.textContent = '[data-preset~="flat"] { --background-color: #f8fafc; --border-radius-md: 4px; }'
			document.head.appendChild(flatStyle)

			// Dark over Flat: flat must appear before dark so dark wins even though flat's static sheet loads later
			syncPresetCascadeStyles(['dark', 'flat'])
			const cascadeEl = document.getElementById('katlux-preset-cascade')
			expect(cascadeEl).not.toBeNull()
			const darkOverFlatCss = cascadeEl!.textContent || ''
			expect(darkOverFlatCss).toContain('[data-preset][data-preset~="flat"]')
			expect(darkOverFlatCss).toContain('[data-preset][data-preset~="dark"]')
			expect(darkOverFlatCss.indexOf('[data-preset][data-preset~="flat"]')).toBeLessThan(
				darkOverFlatCss.indexOf('[data-preset][data-preset~="dark"]')
			)

			// Reversing stack to Flat over Dark must flip cascade order
			syncPresetCascadeStyles(['flat', 'dark'])
			const flatOverDarkCss = cascadeEl!.textContent || ''
			expect(flatOverDarkCss.indexOf('[data-preset][data-preset~="dark"]')).toBeLessThan(
				flatOverDarkCss.indexOf('[data-preset][data-preset~="flat"]')
			)

			// Single preset clears dynamic cascade rules
			syncPresetCascadeStyles('dark')
			expect(cascadeEl!.textContent).toBe('')
		})
	})

	describe('Pure Vue 3 CSR (provide / inject)', () => {
		it('provides and injects scoped config, presetList, activePreset, and syncs <html data-preset>', async () => {
			let captured: ReturnType<typeof useKatluxPreset> | null = null
			let runtimeCtx: ReturnType<typeof useKatluxRuntimeContext> | null = null

			const Child = defineComponent({
				setup() {
					captured = useKatluxPreset()
					runtimeCtx = useKatluxRuntimeContext()
					return () => h('div', { class: 'child' }, String(captured?.activePreset.value))
				}
			})

			const Parent = defineComponent({
				setup() {
					provideKatluxContext({
						config: {
							katluxToolkit: {
								activePreset: 'modern',
								presetList: [
									{ name: 'Default', value: 'default' },
									{ name: 'Modern', value: 'modern' },
									{ name: 'Modern Dark', value: ['modern', 'dark'] }
								]
							}
						}
					})
					return () => h(Child)
				}
			})

			const wrapper = mount(Parent)
			expect(captured!.activePreset.value).toBe('modern')
			expect(captured!.presetList.value).toHaveLength(3)
			expect(document.documentElement.getAttribute('data-preset')).toBe('default modern')
			expect(runtimeCtx!.config.katluxToolkit?.activePreset).toBe('modern')

			captured!.setPreset(['modern', 'dark'])
			await nextTick()

			expect(captured!.activePreset.value).toEqual(['modern', 'dark'])
			expect(runtimeCtx!.config.katluxToolkit?.activePreset).toEqual(['modern', 'dark'])
			expect(document.documentElement.getAttribute('data-preset')).toBe('default modern dark')
			expect(document.cookie).toContain('katlux-active-preset=')
			wrapper.unmount()
		})

		it('resolves translations via injected i18n, globalProperties vue-i18n, and built-in 24-locale dictionaries', () => {
			// Verify 24 built-in locales are present
			expect(Object.keys(builtInLocales)).toHaveLength(24)

			const customT = vi.fn((key: string) => (key === 'Dismiss' ? 'Kapat' : key))
			const InjectedConsumer = defineComponent({
				setup() {
					const { t } = useKatluxI18n()
					return {
						dismissLabel: t('Dismiss'),
						fallbackLabel: t('No tabs open')
					}
				},
				template: '<div class="i18n-out" :data-dismiss="dismissLabel" :data-fallback="fallbackLabel" />'
			})

			const Provider = defineComponent({
				setup() {
					provideKatluxContext({
						config: { katluxToolkit: { locale: 'tr' } },
						i18n: { t: customT, locale: 'tr' }
					})
					return () => h(InjectedConsumer)
				}
			})

			const w1 = mount(Provider)
			expect(w1.find('.i18n-out').attributes('data-dismiss')).toBe('Kapat')
			expect(w1.find('.i18n-out').attributes('data-fallback')).toBe(builtInLocales.tr['No tabs open'])
			w1.unmount()

			// Vue 3 globalProperties ($t / $i18n) without injected context or Nuxt
			const w2 = mount(InjectedConsumer, {
				global: {
					config: {
						globalProperties: {
							$t: (key: string) => (key === 'Dismiss' ? 'Fermer (Vue)' : key),
							$i18n: { locale: ref('fr') }
						} as any
					}
				}
			})
			expect(w2.find('.i18n-out').attributes('data-dismiss')).toBe('Fermer (Vue)')
			expect(w2.find('.i18n-out').attributes('data-fallback')).toBe(builtInLocales.fr['No tabs open'])
			w2.unmount()
		})

		it('falls back to standalone reactive state and document.cookie when neither provide nor Nuxt bridge exists', () => {
			const { activePreset, presetList, setPreset } = useKatluxPreset()
			expect(activePreset.value).toBe('default')
			expect(presetList.value).toEqual([])

			setPreset('dark')
			expect(activePreset.value).toBe('dark')
			expect(document.documentElement.getAttribute('data-preset')).toBe('default dark')

			const resolver = new PresetResolver()
			expect(resolver.getActivePreset()).toBe('dark')

			const DefaultComp = defineComponent({ render: () => h('div', 'default') })
			const resolved = usePresetComponent('KNonExistent', DefaultComp)
			expect(resolved.value).toBe(DefaultComp)
		})
	})

	describe('Nuxt-bridged context', () => {
		it('synchronizes activePreset, appConfig, cookie, resolver, and <html data-preset> through setKatluxBridge', () => {
			const stateRef = ref<string | string[]>('default')
			const cookieRef = ref<string | null>(null)
			const appConfig = reactive({
				katluxToolkit: {
					activePreset: 'default' as string | string[],
					presetList: [
						{ name: 'Default', value: 'default' },
						{ name: 'Modern', value: 'modern' }
					]
				}
			})
			const setActivePresetSpy = vi.fn()

			setKatluxBridge({
				useState: (() => stateRef) as any,
				useCookie: (() => cookieRef) as any,
				useAppConfig: () => appConfig,
				useNuxtApp: (() => ({
					$presetResolver: { setActivePreset: setActivePresetSpy }
				})) as any
			})

			const { activePreset, presetList, setPreset } = useKatluxPreset()
			expect(activePreset.value).toBe('default')
			expect(presetList.value).toHaveLength(2)

			setPreset('modern')
			expect(activePreset.value).toBe('modern')
			expect(stateRef.value).toBe('modern')
			expect(appConfig.katluxToolkit.activePreset).toBe('modern')
			expect(cookieRef.value).toBe('modern')
			expect(setActivePresetSpy).toHaveBeenCalledWith('modern')
			expect(document.documentElement.getAttribute('data-preset')).toBe('default modern')

			// Context symbol remains usable with Vue mount global.provide
			const provided = {
				config: appConfig,
				activePreset: ref<string | string[]>('custom'),
				presetList: ref([]),
				setPreset: vi.fn()
			}
			const w = mount(defineComponent({
				setup() {
					return () => h('span', String(useKatluxPreset().activePreset.value))
				}
			}), {
				global: {
					provide: {
						[KATLUX_CONTEXT_KEY as symbol]: provided
					}
				}
			})
			expect(w.text()).toBe('custom')
			w.unmount()
		})
	})
})
