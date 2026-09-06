import { ref, computed, onMounted, type Ref } from 'vue'
import { useTemplateResolver } from '../utils/TemplateResolver'
import type { TemplateMetadata } from '../utils/TemplateResolver'

export interface UseTemplateOptions {
	componentName: string
	fallbackToDefault?: boolean
}

export interface UseTemplateReturn {
	metadata: Ref<TemplateMetadata>
	isCustomTemplate: Ref<boolean>
	templateName: Ref<string | string[]>
	isLoading: Ref<boolean>
	error: Ref<Error | null>
	refreshTemplate: () => void
}

/**
 * useTemplate - Composable for managing component template resolution
 * 
 * This composable provides:
 * - Template resolution logic for components
 * - Reactive template state
 * - Template loading and error handling
 * - Template refresh capability
 * 
 * @param options - Configuration options
 * @returns Template state and utilities
 * 
 * @example
 * ```typescript
 * const { metadata, isCustomTemplate } = useTemplate({
 *   componentName: 'KButton'
 * })
 * ```
 */
export function useTemplate(options: UseTemplateOptions): UseTemplateReturn {
	const { componentName, fallbackToDefault = true } = options

	const resolver = useTemplateResolver()
	const metadata = ref<TemplateMetadata>(resolver.resolveTemplate(componentName))
	const isLoading = ref(false)
	const error = ref<Error | null>(null)

	const isCustomTemplate = computed(() => {
		return metadata.value.hasCustomTemplate && metadata.value.templateName !== 'default'
	})

	const templateName = computed(() => {
		return metadata.value.templateName
	})

	/**
	 * Refresh template metadata (useful when template changes in dev mode)
	 */
	const refreshTemplate = () => {
		try {
			isLoading.value = true
			error.value = null

			// Clear cache and re-resolve
			resolver.clearCache()
			metadata.value = resolver.resolveTemplate(componentName)
		} catch (e) {
			error.value = e as Error
			console.error(`Failed to refresh template for ${componentName}:`, e)

			// Fallback to default if enabled
			if (fallbackToDefault) {
				console.warn(`Falling back to default template for ${componentName}`)
				resolver.setActiveTemplate('default')
				metadata.value = resolver.resolveTemplate(componentName)
			}
		} finally {
			isLoading.value = false
		}
	}

	// Initialize on mount
	onMounted(() => {
		refreshTemplate()
	})

	return {
		metadata,
		isCustomTemplate,
		templateName,
		isLoading,
		error,
		refreshTemplate,
	}
}

/**
 * useTemplateStyles - Composable for loading custom template styles
 * 
 * This composable handles dynamic loading of custom SCSS styles
 * 
 * @param componentName - Name of the component
 * @returns Style loading state
 */
export function useTemplateStyles(componentName: string) {
	const resolver = useTemplateResolver()
	const metadata = resolver.resolveTemplate(componentName)
	const isLoaded = ref(false)
	const error = ref<Error | null>(null)

	const loadStyles = async () => {
		if (!metadata.hasCustomStyles || !metadata.stylesPath) {
			isLoaded.value = true
			return
		}

		try {
			// In a real implementation, this would dynamically import the SCSS
			// For now, we'll mark it as loaded
			// TODO: Implement dynamic SCSS loading
			isLoaded.value = true
		} catch (e) {
			error.value = e as Error
			console.error(`Failed to load styles for ${componentName}:`, e)
		}
	}

	onMounted(() => {
		loadStyles()
	})

	return {
		isLoaded,
		error,
		loadStyles,
	}
}
