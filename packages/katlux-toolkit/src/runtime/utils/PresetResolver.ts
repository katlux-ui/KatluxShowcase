import { useRuntimeConfig, useAppConfig, useCookie, useNuxtApp, useState } from '#app'
import type {
	IKatluxRuntimeConfig,
	IKatluxToolkitPresetConfig,
	INuxtAppWithPresetResolver,
	PresetMetadata,
	PresetCache
} from '@katlux/toolkit/types'

export type { PresetMetadata, PresetCache } from '@katlux/toolkit/types'

/**
 * PresetResolver - Manages preset resolution and discovery for Katlux components
 * 
 * Handles:
 * - Discovering custom presets in the user's project
 * - Resolving preset paths based on component name and active preset stack
 * - Falling back to default presets when custom ones don't exist
 * - Caching preset resolution for performance
 */
export class PresetResolver {
	private cache: PresetCache = {}
	private activePreset: string | string[] = 'default'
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

			const presetCookie = useCookie('katlux-active-preset')
			if (presetCookie.value) {
				try {
					const val = presetCookie.value as string
					const parsed = (val.startsWith('[') || val.startsWith('{')) ? JSON.parse(val) : val
					this.activePreset = parsed
				} catch {
					this.activePreset = presetCookie.value as string
				}
				if (appConfig.katluxToolkit) {
					(appConfig.katluxToolkit as IKatluxToolkitPresetConfig).activePreset = this.activePreset
				}
			} else if (appConfig.katluxToolkit?.activePreset) {
				this.activePreset = appConfig.katluxToolkit.activePreset as string | string[]
			}

			const publicConfig = (runtimeConfig as IKatluxRuntimeConfig)?.public
			if (publicConfig?.katluxToolkit?.presetsDir) {
				this.presetsDir = publicConfig.katluxToolkit.presetsDir as string
			}
		} catch (error) {
			console.warn('PresetResolver: Could not load configuration, using defaults', error)
		}
	}

	/**
	 * Resolve preset metadata for a given component
	 * @param componentName - Name of the component (e.g., 'KButton')
	 * @returns Preset metadata including paths and availability
	 */
	public resolvePreset(componentName: string): PresetMetadata {
		const keyStr = Array.isArray(this.activePreset) ? this.activePreset.join(',') : this.activePreset
		const cacheKey = `${keyStr}:${componentName}`

		if (this.cache[cacheKey]) {
			return this.cache[cacheKey]
		}

		const metadata: PresetMetadata = {
			componentName,
			presetName: this.activePreset,
			hasCustomPreset: false,
			hasCustomStyles: false,
		}

		const presetList = Array.isArray(this.activePreset) ? this.activePreset : [this.activePreset]
		const candidatePresets = presetList.filter((p: string) => p && p !== 'default')

		if (candidatePresets.length > 0) {
			const targetPreset = candidatePresets[0]
			metadata.presetPath = `${this.presetsDir}/${targetPreset}/${componentName}.pug`
			metadata.stylesPath = `${this.presetsDir}/${targetPreset}/${componentName}.scss`
			metadata.hasCustomPreset = true
			metadata.hasCustomStyles = true
		}

		this.cache[cacheKey] = metadata

		return metadata
	}

	/**
	 * Get the active preset name or array
	 */
	public getActivePreset(): string | string[] {
		return this.activePreset
	}

	/**
	 * Set the active preset (supports string or string[] array for preset stacks)
	 * @param presetName - Name or array of names of the presets to activate
	 */
	public setActivePreset(presetName: string | string[]): void {
		if (JSON.stringify(this.activePreset) !== JSON.stringify(presetName)) {
			this.activePreset = presetName
			this.clearCache()

			try {
				const appConfig = useAppConfig()
				if (appConfig?.katluxToolkit) {
					(appConfig.katluxToolkit as IKatluxToolkitPresetConfig).activePreset = presetName
				}
			} catch {
				// Outside active Nuxt context
			}

			try {
				const activePresetState = useState<string | string[]>('katlux-active-preset-state')
				activePresetState.value = presetName
			} catch {
				// Outside active Nuxt context
			}

			try {
				const presetCookie = useCookie('katlux-active-preset')
				presetCookie.value = typeof presetName === 'string' ? presetName : JSON.stringify(presetName)
			} catch {
				// Fallback when called outside active Nuxt context
				if (typeof document !== 'undefined') {
					const val = typeof presetName === 'string' ? presetName : JSON.stringify(presetName)
					document.cookie = `katlux-active-preset=${encodeURIComponent(val)}; path=/; max-age=31536000; SameSite=Lax`
				}
			}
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
 */
export function usePresetResolver(): PresetResolver {
	const nuxtApp = useNuxtApp() as unknown as INuxtAppWithPresetResolver<PresetResolver>
	return nuxtApp.$presetResolver as PresetResolver
}
