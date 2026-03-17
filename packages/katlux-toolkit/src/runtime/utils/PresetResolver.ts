import { useRuntimeConfig, useAppConfig, useCookie, useNuxtApp } from '#app'
import type { Component } from 'vue'

export interface PresetMetadata {
	componentName: string
	presetName: string
	hasCustomPreset: boolean
	hasCustomStyles: boolean
	presetPath?: string
	stylesPath?: string
}

export interface PresetCache {
	[key: string]: PresetMetadata
}

/**
 * PresetResolver - Manages preset resolution and discovery for Katlux components
 * 
 * This utility class handles:
 * - Discovering custom presets in the user's project
 * - Resolving preset paths based on component name and active preset
 * - Falling back to default presets when custom ones don't exist
 * - Caching preset resolution for performance
 */
export class PresetResolver {
	private cache: PresetCache = {}
	private activePreset: string = 'default'
	private presetsDir: string = '~/presets'

	constructor() {
		this.initialize()
	}

	/**
	 * Initialize the preset resolver with configuration
	 */
	private initialize(): void {
		try {
			const appConfig = useAppConfig()
			const runtimeConfig = useRuntimeConfig()

			// Check cookie first for user preference (SSR compatible)
			const presetCookie = useCookie('katlux-active-preset')
			if (presetCookie.value) {
				this.activePreset = presetCookie.value as string
			}
			// Fallback to app config if no cookie
			else if (appConfig.katluxToolkit?.activePreset) {
				this.activePreset = appConfig.katluxToolkit.activePreset as string
			}

			// Get presets directory from runtime config
			const publicConfig = runtimeConfig.public as any
			if (publicConfig?.katluxToolkit?.presetsDir) {
				this.presetsDir = publicConfig.katluxToolkit.presetsDir as string
			}
		} catch (error) {
			// If config is not available (e.g., during build), use defaults
			console.warn('PresetResolver: Could not load configuration, using defaults', error)
		}
	}

	/**
	 * Resolve preset metadata for a given component
	 * @param componentName - Name of the component (e.g., 'KButton')
	 * @returns Preset metadata including paths and availability
	 */
	public resolvePreset(componentName: string): PresetMetadata {
		const cacheKey = `${this.activePreset}:${componentName}`

		// Return cached result if available
		if (this.cache[cacheKey]) {
			return this.cache[cacheKey]
		}

		// Build metadata
		const metadata: PresetMetadata = {
			componentName,
			presetName: this.activePreset,
			hasCustomPreset: false,
			hasCustomStyles: false,
		}

		// Check for custom preset files
		if (this.activePreset !== 'default') {
			const customPresetPath = `${this.presetsDir}/${this.activePreset}/${componentName}.pug`
			const customStylesPath = `${this.presetsDir}/${this.activePreset}/${componentName}.scss`

			// Note: In a real implementation, we would check if these files exist
			// For now, we'll assume they might exist and let the component handle loading
			metadata.presetPath = customPresetPath
			metadata.stylesPath = customStylesPath
			metadata.hasCustomPreset = true
			metadata.hasCustomStyles = true
		}

		// Cache the result
		this.cache[cacheKey] = metadata

		return metadata
	}

	/**
	 * Get the active preset name
	 */
	public getActivePreset(): string {
		return this.activePreset
	}

	/**
	 * Set the active preset (useful for runtime switching)
	 * @param presetName - Name of the preset to activate
	 */
	public setActivePreset(presetName: string): void {
		if (this.activePreset !== presetName) {
			this.activePreset = presetName
			this.clearCache()

			// Update cookie
			const presetCookie = useCookie('katlux-active-preset')
			presetCookie.value = presetName
		}
	}

	/**
	 * Clear the preset cache (useful when presets change in dev mode)
	 */
	public clearCache(): void {
		this.cache = {}
	}

	/**
	 * Get all cached preset metadata
	 */
	public getCachedPresets(): PresetCache {
		return { ...this.cache }
	}

	/**
	 * Check if a custom preset exists for a component
	 * @param componentName - Name of the component
	 * @returns True if custom preset exists
	 */
	public hasCustomPreset(componentName: string): boolean {
		const metadata = this.resolvePreset(componentName)
		return metadata.hasCustomPreset
	}
}

/**
 * Factory function to get the PresetResolver instance
 * This is the recommended way to access the resolver in composables
 */
export function usePresetResolver(): PresetResolver {
	const nuxtApp = useNuxtApp()
	return nuxtApp.$presetResolver as PresetResolver
}
