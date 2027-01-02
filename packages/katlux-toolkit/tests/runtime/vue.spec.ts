import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick } from 'vue'
import { getGlobalDataProviderConfig, setGlobalDataProviderConfig, CFlatClientDataProvider } from '@katlux/providers'
import { createKatlux, useKatluxPreset, useKatluxRuntimeContext, clearPresetComponentCache } from '../../src/vue'
import { resetStandaloneKatluxState } from '../../src/runtime/composables/useKatluxContext'

describe('createKatlux', () => {
	let container: HTMLDivElement

	beforeEach(() => {
		clearPresetComponentCache()
		resetStandaloneKatluxState()
		setGlobalDataProviderConfig({ locale: undefined })
		document.cookie = 'katlux-active-preset=; path=/; max-age=0'
		document.documentElement.removeAttribute('data-preset')
		const existingPortal = document.getElementById('katlux-toast-portal')
		if (existingPortal) existingPortal.remove()
		container = document.createElement('div')
		document.body.appendChild(container)
	})

	afterEach(() => {
		container.remove()
		const existingPortal = document.getElementById('katlux-toast-portal')
		if (existingPortal) existingPortal.remove()
		document.cookie = 'katlux-active-preset=; path=/; max-age=0'
	})

	it('initializes katluxToolkit and katluxProviders with the same config shape as Nuxt app.config', () => {
		let capturedPreset: string | string[] = ''
		let capturedListLen = 0

		const Child = defineComponent({
			setup() {
				const { activePreset, presetList } = useKatluxPreset()
				capturedPreset = activePreset.value
				capturedListLen = presetList.value.length
				return () => h('div', { class: 'child' }, String(capturedPreset))
			}
		})

		const app = createApp(Child)
		app.use(createKatlux({
			katluxToolkit: {
				activePreset: ['dark', 'modern'],
				presetList: [
					{ name: 'Default', value: 'default' },
					{ name: 'Modern', value: 'modern' },
					{ name: 'Dark', value: 'dark' },
					{ name: 'Dark over Modern', value: ['dark', 'modern'] }
				]
			},
			katluxProviders: {
				locale: 'de-DE'
			},
			toastPortal: false
		}))

		const hasDirective = Boolean(app.directive('click-outside'))
		app.mount(container)

		expect(capturedPreset).toEqual(['dark', 'modern'])
		expect(capturedListLen).toBe(4)
		expect(hasDirective).toBe(true)
		expect(document.documentElement.getAttribute('data-preset')).toBe('default dark modern')
		expect(getGlobalDataProviderConfig().locale).toBe('de-DE')

		const dp = new CFlatClientDataProvider()
		dp.setData([{ id: 1, name: 'Alpha' }])
		expect(dp.locale).toBe('de-DE')

		app.unmount()
	})

	it('switches stacked presets at runtime and updates <html data-preset>', async () => {
		let switchFn: ((preset: string | string[]) => void) | null = null
		let activeValue: () => string | string[] = () => ''

		const Child = defineComponent({
			setup() {
				const { activePreset, setPreset } = useKatluxPreset()
				switchFn = setPreset
				activeValue = () => activePreset.value
				return () => h('span', Array.isArray(activePreset.value) ? activePreset.value.join(',') : activePreset.value)
			}
		})

		const app = createApp(Child)
		app.use(createKatlux({
			katluxToolkit: { activePreset: 'default' },
			toastPortal: false
		}))
		app.mount(container)

		expect(document.documentElement.getAttribute('data-preset')).toBe('default')

		switchFn!(['modern', 'custom'])
		await nextTick()
		expect(activeValue()).toEqual(['modern', 'custom'])
		expect(document.documentElement.getAttribute('data-preset')).toBe('default modern custom')
		expect(container.textContent).toBe('modern,custom')

		switchFn!('dark')
		await nextTick()
		expect(activeValue()).toBe('dark')
		expect(document.documentElement.getAttribute('data-preset')).toBe('default dark')

		app.unmount()
	})

	it('registers preset loaders, block components, and explicit components', () => {
		const CustomBlock = defineComponent({
			name: 'KCustomBlock',
			render: () => h('div', { class: 'custom-block' }, 'block-ok')
		})
		const ExplicitComp = defineComponent({
			name: 'KExplicitComp',
			render: () => h('div', { class: 'explicit-comp' }, 'explicit-ok')
		})
		const presetInstall = vi.fn()
		const blockInstall = vi.fn()

		const Root = defineComponent({
			setup() {
				const ctx = useKatluxRuntimeContext()
				return () => h('div', [
					h(CustomBlock),
					h(ExplicitComp),
					h('span', { class: 'preset' }, String(ctx.activePreset.value))
				])
			}
		})

		const app = createApp(Root)
		app.use(createKatlux({
			presets: [{ name: 'acme', loaders: {}, install: presetInstall }],
			blocks: [{ name: 'custom', components: { KCustomBlock: CustomBlock }, install: blockInstall }],
			components: { KExplicitComp: ExplicitComp },
			toastPortal: false
		}))
		app.mount(container)

		expect(presetInstall).toHaveBeenCalledTimes(1)
		expect(blockInstall).toHaveBeenCalledTimes(1)
		expect(app.component('KCustomBlock')).toBeTruthy()
		expect(app.component('KExplicitComp')).toBeTruthy()
		expect(container.querySelector('.custom-block')?.textContent).toBe('block-ok')
		expect(container.querySelector('.explicit-comp')?.textContent).toBe('explicit-ok')

		app.unmount()
	})

	it('auto-detects vue-i18n globalProperties $t and $i18n when options.i18n is omitted', () => {
		let capturedI18n: { t?: (k: string) => string; locale?: unknown } | null | undefined

		const Root = defineComponent({
			setup() {
				const ctx = useKatluxRuntimeContext()
				capturedI18n = ctx.i18n
				return () => h('div')
			}
		})

		const app = createApp(Root)
		app.config.globalProperties.$t = (key: string) => `tr:${key}`
		app.config.globalProperties.$i18n = { locale: 'fr-FR' }
		app.use(createKatlux({ toastPortal: false }))
		app.mount(container)

		expect(capturedI18n?.t?.('common.ok')).toBe('tr:common.ok')
		expect(capturedI18n?.locale).toBe('fr-FR')

		app.unmount()
	})

	it('respects toastPortal: false and does not create portal element', async () => {
		const app = createApp(defineComponent({ render: () => h('div') }))
		app.use(createKatlux({ toastPortal: false }))
		app.mount(container)
		await Promise.resolve()
		await nextTick()
		expect(document.getElementById('katlux-toast-portal')).toBeNull()
		app.unmount()
	})
})
