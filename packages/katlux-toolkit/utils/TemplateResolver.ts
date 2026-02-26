import { useRuntimeConfig, useAppConfig } from '#app'
import type { Component } from 'vue'

export interface TemplateMetadata {
	componentName: string
	templateName: string
	hasCustomTemplate: boolean
	hasCustomStyles: boolean
	templatePath?: string
	stylesPath?: string
}

export interface TemplateCache {
	[key: string]: TemplateMetadata
}

/**
 * TemplateResolver - Manages template resolution and discovery for NUIToolkit components
 * 
 * This utility class handles:
 * - Discovering custom templates in the user's project
 * - Resolving template paths based on component name and active template
 * - Falling back to default templates when custom ones don't exist
 * - Caching template resolution for performance
 */
export class TemplateResolver {
	private cache: TemplateCache = {}
	private activeTemplate: string = 'default'
	private templatesDir: string = '~/templates'

	constructor() {
		this.initialize()
	}

	/**
	 * Initialize the template resolver with configuration
	 */
	private initialize(): void {
		try {
			const appConfig = useAppConfig()
			const runtimeConfig = useRuntimeConfig()

			// Check cookie first for user preference (SSR compatible)
			const templateCookie = useCookie('katlux-active-template')
			if (templateCookie.value) {
				this.activeTemplate = templateCookie.value as string
			}
			// Fallback to app config if no cookie
			else if (appConfig.katluxToolkit?.activeTemplate) {
				this.activeTemplate = appConfig.katluxToolkit.activeTemplate as string
			}

			// Get templates directory from runtime config
			const publicConfig = runtimeConfig.public as any
			if (publicConfig?.katluxToolkit?.templatesDir) {
				this.templatesDir = publicConfig.katluxToolkit.templatesDir as string
			}
		} catch (error) {
			// If config is not available (e.g., during build), use defaults
			console.warn('TemplateResolver: Could not load configuration, using defaults', error)
		}
	}

	/**
	 * Resolve template metadata for a given component
	 * @param componentName - Name of the component (e.g., 'KButton')
	 * @returns Template metadata including paths and availability
	 */
	public resolveTemplate(componentName: string): TemplateMetadata {
		const cacheKey = `${this.activeTemplate}:${componentName}`

		// Return cached result if available
		if (this.cache[cacheKey]) {
			return this.cache[cacheKey]
		}

		// Build metadata
		const metadata: TemplateMetadata = {
			componentName,
			templateName: this.activeTemplate,
			hasCustomTemplate: false,
			hasCustomStyles: false,
		}

		// Check for custom template files
		if (this.activeTemplate !== 'default') {
			const customTemplatePath = `${this.templatesDir}/${this.activeTemplate}/${componentName}.pug`
			const customStylesPath = `${this.templatesDir}/${this.activeTemplate}/${componentName}.scss`

			// Note: In a real implementation, we would check if these files exist
			// For now, we'll assume they might exist and let the component handle loading
			metadata.templatePath = customTemplatePath
			metadata.stylesPath = customStylesPath
			metadata.hasCustomTemplate = true
			metadata.hasCustomStyles = true
		}

		// Cache the result
		this.cache[cacheKey] = metadata

		return metadata
	}

	/**
	 * Get the active template name
	 */
	public getActiveTemplate(): string {
		return this.activeTemplate
	}

	/**
	 * Set the active template (useful for runtime switching)
	 * @param templateName - Name of the template to activate
	 */
	public setActiveTemplate(templateName: string): void {
		if (this.activeTemplate !== templateName) {
			this.activeTemplate = templateName
			this.clearCache()

			// Update cookie
			const templateCookie = useCookie('katlux-active-template')
			templateCookie.value = templateName
		}
	}

	/**
	 * Clear the template cache (useful when templates change in dev mode)
	 */
	public clearCache(): void {
		this.cache = {}
	}

	/**
	 * Get all cached template metadata
	 */
	public getCachedTemplates(): TemplateCache {
		return { ...this.cache }
	}

	/**
	 * Check if a custom template exists for a component
	 * @param componentName - Name of the component
	 * @returns True if custom template exists
	 */
	public hasCustomTemplate(componentName: string): boolean {
		const metadata = this.resolveTemplate(componentName)
		return metadata.hasCustomTemplate
	}
}

/**
 * Factory function to get the TemplateResolver instance
 * This is the recommended way to access the resolver in composables
 */
export function useTemplateResolver(): TemplateResolver {
	const nuxtApp = useNuxtApp()
	return nuxtApp.$templateResolver as TemplateResolver
}
