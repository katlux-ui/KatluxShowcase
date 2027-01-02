import { createVNode, render, type App, type Plugin } from 'vue'
import { setGlobalDataProviderConfig } from '@katlux/providers'
import type { IKatluxRuntimeContext, IKatluxVueOptions } from '../types'
import { provideKatluxContext } from './runtime/composables/useKatluxContext'
import { registerPresetComponents } from './runtime/composables/usePresetComponent'
import { clickOutside } from './runtime/directives/clickOutside'
import { PresetResolver } from './runtime/utils/PresetResolver'

export type { IKatluxVueOptions, IKatluxVuePreset, IKatluxVueBlock } from '../types'
export {
	provideKatluxContext,
	useKatluxRuntimeContext,
	useKatluxContext,
	KATLUX_CONTEXT_KEY
} from './runtime/composables/useKatluxContext'
export { useKatluxPreset } from './runtime/composables/useKatluxPreset'
export { registerPresetComponents, clearPresetComponentCache } from './runtime/composables/usePresetComponent'
export { resolveLinkComponent, isExternalUrl } from './runtime/utils/link'

interface IKatluxGlobalRegistry {
	__katlux_global_components?: Record<string, import('vue').Component>
}

/**
 * Vue 3 plugin initializing the Katlux runtime context, directives, provider configuration,
 * presets, blocks, and toast portal with the exact same configuration shape as Nuxt's `app.config.ts`.
 */
export function createKatlux(options: IKatluxVueOptions = {}): Plugin {
	return {
		install(app: App) {
			// 1. Configure @katlux/providers global options (e.g. locale)
			if (options.katluxProviders) {
				setGlobalDataProviderConfig(options.katluxProviders)
			}

			// 2. Auto-detect vue-i18n from globalProperties when not explicitly supplied
			let resolvedI18n: IKatluxRuntimeContext['i18n'] = options.i18n ?? null
			if (!resolvedI18n) {
				const gp = app.config.globalProperties as Record<string, unknown>
				const i18nObj = gp.$i18n as {
					t?: (...args: unknown[]) => string
					locale?: string | { value?: string }
				} | undefined
				const tFn = typeof gp.$t === 'function'
					? (gp.$t as (...args: unknown[]) => string)
					: (typeof i18nObj?.t === 'function' ? i18nObj.t.bind(i18nObj) : undefined)
				if (tFn || i18nObj?.locale) {
					resolvedI18n = {
						t: tFn as NonNullable<IKatluxRuntimeContext['i18n']>['t'],
						locale: i18nObj?.locale
					}
				}
			}

			// 3. Provide scoped Katlux runtime context (activePreset, presetList, setPreset, cookies, <html data-preset>)
			const context = provideKatluxContext({
				config: {
					katluxToolkit: options.katluxToolkit ? { ...options.katluxToolkit } : {},
					katluxProviders: options.katluxProviders ? { ...options.katluxProviders } : undefined
				},
				i18n: resolvedI18n,
				linkComponent: options.linkComponent ?? null
			}, app)

			// 4. Register v-click-outside directive
			app.directive('click-outside', clickOutside)

			// 5. Register preset packages passed to createKatlux({ presets: [...] })
			if (Array.isArray(options.presets)) {
				for (const preset of options.presets) {
					if (preset.loaders) {
						registerPresetComponents(preset.name, preset.loaders)
					}
					if (typeof preset.install === 'function') {
						preset.install(app)
					}
				}
			}

			// 6. Register block packages passed to createKatlux({ blocks: [...] })
			if (Array.isArray(options.blocks)) {
				for (const block of options.blocks) {
					if (block.components) {
						for (const [name, comp] of Object.entries(block.components)) {
							app.component(name, comp)
						}
					}
					if (typeof block.install === 'function') {
						block.install(app)
					}
				}
			}

			// 7. Register any explicit or Vite-provided global components
			const globalRegistry = (globalThis as unknown as IKatluxGlobalRegistry).__katlux_global_components
			if (globalRegistry) {
				for (const [name, comp] of Object.entries(globalRegistry)) {
					if (!app.component(name)) {
						app.component(name, comp)
					}
				}
			}
			if (options.components) {
				for (const [name, comp] of Object.entries(options.components)) {
					app.component(name, comp)
				}
			}

			// 8. Expose PresetResolver aligned with the provided context
			const resolver = new PresetResolver()
			app.config.globalProperties.$presetResolver = resolver
			app.provide('katluxPresetResolver', resolver)
			// Keep global helper reference in sync with context preset
			app.config.globalProperties.$katlux = context

			// 9. Mount KToastContainer portal in browser DOM environments (matching Nuxt toastPlugin.client.ts)
			if (options.toastPortal !== false && typeof document !== 'undefined') {
				queueMicrotask(async () => {
					if (typeof document === 'undefined' || document.getElementById('katlux-toast-portal')) return
					try {
						const { default: KToastContainer } = await import('./runtime/components/KToastContainer/KToastContainer.global.vue')
						if (document.getElementById('katlux-toast-portal')) return
						const portal = document.createElement('div')
						portal.id = 'katlux-toast-portal'
						document.body.appendChild(portal)

						const vnode = createVNode(KToastContainer)
						vnode.appContext = app._context
						render(vnode, portal)
					} catch {
						// Ignore if toast portal fails to load in stripped test environments
					}
				})
			}
		}
	}
}

export default createKatlux
