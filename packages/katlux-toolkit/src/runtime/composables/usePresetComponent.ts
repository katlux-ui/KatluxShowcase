import { computed, defineAsyncComponent, type Component } from 'vue'
import { useAppConfig } from '#app'

/**
 * Registry mapping preset names to their respective module loaders (via import.meta.glob).
 * Preset modules must inject their components here via a Nuxt Plugin.
 */
export const presetLoadersRegistry = new Map<string, Record<string, () => Promise<any>>>()

/**
 * API for Nuxt modules to dynamically map their generated components
 */
export function registerPresetComponents(presetName: string, loaders: Record<string, () => Promise<any>>) {
	presetLoadersRegistry.set(presetName, loaders)
}

/**
 * Composable for dynamically loading preset components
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
	const activePreset = computed(() => appConfig.katluxToolkit?.activePreset || 'default')

	return computed(() => {
		if (activePreset.value === 'default') {
			return defaultComponent
		}

		let loader: (() => Promise<any>) | undefined

		const externalLoaders = presetLoadersRegistry.get(activePreset.value)
		if (externalLoaders) {
			// External presets are expected to be keyed relative to their components directory
			const key = `./components/${componentBaseName}/${componentBaseName}.vue`
			loader = externalLoaders[key]
		}

		// Fallback for internal toolkit presets if not found
		if (!loader) {
			const internalLoaders = import.meta.glob([
				'../presets/**/*.vue',
				'../../runtime/presets/**/*.vue'
			])
			const internalKey = `../presets/${activePreset.value}/components/${componentBaseName}/${componentBaseName}.vue`
			loader = internalLoaders[internalKey] as (() => Promise<any>)

			if (!loader) {
				const altKey = `../../runtime/presets/${activePreset.value}/components/${componentBaseName}/${componentBaseName}.vue`
				loader = internalLoaders[altKey] as (() => Promise<any>)
			}
		}

		if (!loader) {
			console.warn(`[${componentBaseName}] Preset "${activePreset.value}" not found, falling back to default`)
			return defaultComponent
		}

		// Because defineAsyncComponent evaluates immediately when returned, Nuxt handles the chunking beautifully natively
		return defineAsyncComponent({
			loader: loader,
			errorComponent: defaultComponent as any
		})
	})
}


