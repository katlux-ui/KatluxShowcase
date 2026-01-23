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

		// Dynamically load from templates directory using path structure
		// templates/{templateName}/{Component}/{Component}.vue
		const asyncComp = defineAsyncComponent({
			loader: () => import(`../../../templates/${activeTemplate.value}/components/${componentBaseName}/${componentBaseName}.vue`)
				.catch((e) => {
					console.warn(
						`[${componentBaseName}] Template "${activeTemplate.value}" not found, falling back to default`,
						e
					)
					return Promise.resolve(defaultComponent)
				}),
		})

		componentCache.set(cacheKey, asyncComp)
		return asyncComp
	})
}
