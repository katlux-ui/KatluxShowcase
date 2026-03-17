import { computed, defineAsyncComponent, type Component } from 'vue'
import { useAppConfig } from '#app'

/**
 * Composable for dynamically loading preset components
 * 
 * This enables the preset system to work with any custom preset name
 * without hardcoding preset names in components.
 * 
 * @param componentBaseName - Base name of the component (e.g., 'KButton')
 * @param defaultComponent - The default preset component to fall back to
 * @returns The resolved preset component
 * 
 * @example
 * ```typescript
 * const presetComponent = usePresetComponent('KButton', KButtonDefault)
 * // With activePreset: 'modern' → resolves to KButtonModern
 * // With activePreset: 'dark' → resolves to KButtonDark
 * // With activePreset: 'my-theme' → resolves to KButtonMyTheme
 * ```
 */
const componentCache = new Map<string, Component>()

// Pre-define globs for all possible preset components
const modernComponents = import.meta.glob('../../../../katlux-preset-modern/src/runtime/components/**/*.vue')
const toolkitPresets = import.meta.glob('../presets/**/*.vue')

export function usePresetComponent(
	componentBaseName: string,
	defaultComponent: Component
) {
	const appConfig = useAppConfig()
	const activePreset = computed(() => appConfig.katluxToolkit?.activePreset || 'default')

	return computed(() => {
		// Use default component for 'default' preset
		if (activePreset.value === 'default') {
			return defaultComponent
		}

		const cacheKey = `${activePreset.value}:${componentBaseName}`
		if (componentCache.has(cacheKey)) {
			return componentCache.get(cacheKey)!
		}

		let loader: (() => Promise<any>) | undefined

		if (activePreset.value === 'modern') {
			const path = `../../../../katlux-preset-modern/src/runtime/components/${componentBaseName}/${componentBaseName}.vue`
			loader = modernComponents[path] as (() => Promise<any>)
		} else {
			const path = `../presets/${activePreset.value}/components/${componentBaseName}/${componentBaseName}.vue`
			loader = toolkitPresets[path] as (() => Promise<any>)
		}

		if (!loader) {
			console.warn(`[${componentBaseName}] Preset "${activePreset.value}" not found, falling back to default`)
			return defaultComponent
		}

		const asyncComp = defineAsyncComponent({
			loader: loader,
			errorComponent: defaultComponent as any
		})

		componentCache.set(cacheKey, asyncComp)
		return asyncComp
	})
}
