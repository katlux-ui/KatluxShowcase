import { computed, defineAsyncComponent, type Component } from 'vue'
import { useAppConfig, useState } from '#app'

/**
 * Registry mapping preset names to their respective module loaders (via import.meta.glob).
 * Preset modules inject their components via a Nuxt Plugin.
 * Uses Nuxt useState to prevent cross-request SSR state leakage.
 */
export function usePresetLoadersRegistry() {
	return useState<Record<string, Record<string, () => Promise<any>>>>('katlux-preset-loaders-registry', () => ({}))
}

/**
 * API for Nuxt modules to dynamically map their generated components
 */
export function registerPresetComponents(presetName: string, loaders: Record<string, () => Promise<any>>) {
	const registry = usePresetLoadersRegistry()
	registry.value[presetName] = loaders
}

/**
 * Composable for dynamically loading preset components across a cascade of active presets
 * 
 * @param componentBaseName - Base name of the component (e.g., 'KButton')
 * @param defaultComponent - The default preset component to fall back to
 * @returns The resolved Async Component
 */
export function usePresetComponent(
	componentBaseName: string,
	defaultComponent: Component
) {
	const appConfig = useAppConfig()
	const registry = usePresetLoadersRegistry()

	const presetStack = computed(() => {
		const raw = appConfig.katluxToolkit?.activePreset
		const list = Array.isArray(raw) ? raw : (raw ? [raw] : [])
		return [...list.filter((p: string) => p && p !== 'default'), 'default']
	})

	return computed(() => {
		let loader: (() => Promise<any>) | undefined

		for (const presetName of presetStack.value) {
			if (presetName === 'default') break

			const externalLoaders = registry.value[presetName]
			if (externalLoaders) {
				const key = `./components/${componentBaseName}/${componentBaseName}.vue`
				loader = externalLoaders[key]
			}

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

			if (loader) {
				break
			}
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
