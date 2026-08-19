import { computed, defineAsyncComponent, shallowReactive, type Component } from 'vue'
import { useAppConfig } from '#app'

/**
 * Module-level registry mapping preset names to their respective module loaders.
 *
 * IMPORTANT: We intentionally use a module-level shallowReactive instead of Nuxt's
 * useState here. useState pushes its value into Nuxt's SSR payload which is
 * serialized via `devalue`. Loader functions (`() => import(…)`) are not
 * serializable and cause "Cannot stringify a function" crashes at render time.
 *
 * Loader functions are determined at build time and are identical for every SSR
 * request, so a module-level store is safe — there is no per-request data here.
 */
const _loadersRegistry = shallowReactive<Record<string, Record<string, () => Promise<any>>>>({})

/**
 * API for Nuxt preset plugins to register their component loaders.
 */
export function registerPresetComponents(presetName: string, loaders: Record<string, () => Promise<any>>) {
	_loadersRegistry[presetName] = loaders
}

/**
 * Composable for dynamically loading preset components across a cascade of active presets.
 *
 * @param componentBaseName - Base name of the component (e.g., 'KButton')
 * @param defaultComponent - The default preset component to fall back to
 * @returns A computed ref resolving to the correct Component for the active preset stack
 */
export function usePresetComponent(
	componentBaseName: string,
	defaultComponent: Component
) {
	const appConfig = useAppConfig()

	const presetStack = computed(() => {
		const raw = (appConfig as any).katluxToolkit?.activePreset
		const list = Array.isArray(raw) ? raw : (raw ? [raw] : [])
		return [...list.filter((p: string) => p && p !== 'default'), 'default']
	})

	return computed(() => {
		let loader: (() => Promise<any>) | undefined

		for (const presetName of presetStack.value) {
			if (presetName === 'default') break

			// 1. Check external preset loaders registered via registerPresetComponents()
			const externalLoaders = _loadersRegistry[presetName]
			if (externalLoaders) {
				const key = `./components/${componentBaseName}/${componentBaseName}.vue`
				loader = externalLoaders[key]
			}

			// 2. Fall back to scanning internal preset files via import.meta.glob
			if (!loader) {
				const internalLoaders = import.meta.glob([
					'../presets/**/*.vue',
					'../../runtime/presets/**/*.vue',
					'~/presets/**/*.vue',
					'@/presets/**/*.vue'
				])
				const candidateKeys = [
					`../presets/${presetName}/components/${componentBaseName}/${componentBaseName}.vue`,
					`../../runtime/presets/${presetName}/components/${componentBaseName}/${componentBaseName}.vue`,
					`/app/presets/${presetName}/components/${componentBaseName}/${componentBaseName}.vue`,
					`/presets/${presetName}/components/${componentBaseName}/${componentBaseName}.vue`
				]

				for (const [key, importFn] of Object.entries(internalLoaders)) {
					for (const candidate of candidateKeys) {
						if (key.endsWith(candidate)) {
							loader = importFn as (() => Promise<any>)
							break
						}
					}
					if (loader) break
				}
			}

			if (loader) break
		}

		if (!loader) {
			return defaultComponent
		}

		return defineAsyncComponent({
			loader: loader,
			errorComponent: defaultComponent as any
		})
	})
}
