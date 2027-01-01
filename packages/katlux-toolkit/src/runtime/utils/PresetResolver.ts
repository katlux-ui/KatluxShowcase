import {
	KATLUX_PRESET_STATE_KEY,
	getKatluxBridgeFn,
	getStandalonePresetRef,
	readPresetCookie,
	syncDocumentPreset,
	writePresetCookie
} from '../composables/useKatluxContext'
import type {
	IKatluxAppConfigCompat,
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
			const useAppConfigFn = getKatluxBridgeFn('useAppConfig')
			const useRuntimeConfigFn = getKatluxBridgeFn('useRuntimeConfig')
			const appConfig: IKatluxAppConfigCompat | null = useAppConfigFn ? useAppConfigFn() : null
			const runtimeConfig: IKatluxRuntimeConfig | null = useRuntimeConfigFn ? useRuntimeConfigFn() : null

			const cookiePreset = readPresetCookie()
			if (cookiePreset !== null) {
				this.activePreset = cookiePreset
				if (appConfig?.katluxToolkit) {
					(appConfig.katluxToolkit as IKatluxToolkitPresetConfig).activePreset = this.activePreset
				}
			} else if (appConfig?.katluxToolkit?.activePreset) {
				this.activePreset = appConfig.katluxToolkit.activePreset as string | string[]
			}

			const publicConfig = runtimeConfig?.public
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
				const useAppConfigFn = getKatluxBridgeFn('useAppConfig')
				const appConfig = useAppConfigFn ? useAppConfigFn() : null
				if (appConfig?.katluxToolkit) {
					(appConfig.katluxToolkit as IKatluxToolkitPresetConfig).activePreset = presetName
				}
			} catch {
				// Outside active Nuxt context
			}

			try {
				const useStateFn = getKatluxBridgeFn('useState')
				if (useStateFn) {
					const activePresetState = useStateFn<string | string[]>(KATLUX_PRESET_STATE_KEY)
					if (activePresetState) {
						activePresetState.value = presetName
					}
				}
			} catch {
				// Outside active Nuxt context
			}

			getStandalonePresetRef().value = presetName
			writePresetCookie(presetName)
			syncDocumentPreset(presetName)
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

let _standalonePresetResolver: PresetResolver | null = null

/**
 * Factory function to get the PresetResolver instance
 */
export function usePresetResolver(): PresetResolver {
	const useNuxtAppFn = getKatluxBridgeFn('useNuxtApp')
	if (useNuxtAppFn) {
		try {
			const nuxtApp = useNuxtAppFn() as unknown as INuxtAppWithPresetResolver<PresetResolver>
			if (nuxtApp?.$presetResolver) {
				return nuxtApp.$presetResolver
			}
		} catch {
			// Outside active Nuxt context
		}
	}
	if (!_standalonePresetResolver) {
		_standalonePresetResolver = new PresetResolver()
	}
	return _standalonePresetResolver
}
