import { computed, defineAsyncComponent, type Component } from 'vue'
import { useAppConfig } from '#app'

/**
 * Composable for dynamically loading template components
 * 
 * This enables the templating system to work with any custom template name
 * without hardcoding template names in components.
 * 
 * @param componentBaseName - Base name of the component (e.g., 'UIButton')
 * @param defaultComponent - The default template component to fall back to
 * @returns The resolved template component
 * 
 * @example
 * ```typescript
 * const templateComponent = useTemplateComponent('UIButton', UIButtonDefault)
 * // With activeTemplate: 'modern' → resolves to UIButtonModern
 * // With activeTemplate: 'dark' → resolves to UIButtonDark
 * // With activeTemplate: 'my-theme' → resolves to UIButtonMyTheme
 * ```
 */
const componentCache = new Map<string, Component>()

// Pre-define globs for all possible template components
const modernComponents = import.meta.glob('../../nui-template-modern/components/**/*.vue')
const toolkitTemplates = import.meta.glob('../templates/**/*.vue')

export function useTemplateComponent(
	componentBaseName: string,
	defaultComponent: Component
) {
	const appConfig = useAppConfig()
	const activeTemplate = computed(() => appConfig.nuitoolkit?.activeTemplate || 'default')

	return computed(() => {
		// Use default component for 'default' template
		if (activeTemplate.value === 'default') {
			return defaultComponent
		}

		const cacheKey = `${activeTemplate.value}:${componentBaseName}`
		if (componentCache.has(cacheKey)) {
			return componentCache.get(cacheKey)!
		}

		let loader: (() => Promise<any>) | undefined

		if (activeTemplate.value === 'modern') {
			const path = `../../nui-template-modern/components/${componentBaseName}/${componentBaseName}.vue`
			loader = modernComponents[path] as (() => Promise<any>)
		} else {
			const path = `../templates/${activeTemplate.value}/components/${componentBaseName}/${componentBaseName}.vue`
			loader = toolkitTemplates[path] as (() => Promise<any>)
		}

		if (!loader) {
			console.warn(`[${componentBaseName}] Template "${activeTemplate.value}" not found, falling back to default`)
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
