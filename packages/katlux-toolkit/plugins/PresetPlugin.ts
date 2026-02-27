import { defineNuxtPlugin } from '#app'
import { PresetResolver } from '../utils/PresetResolver'

/**
 * Katlux Preset Plugin
 * 
 * This plugin initializes the preset system on app startup:
 * - Creates the PresetResolver singleton
 * - Discovers available presets
 * - Sets up preset watchers in dev mode
 * - Provides global preset utilities
 */
export default defineNuxtPlugin((nuxtApp) => {
	// Initialize the preset resolver (per request for SSR safety)
	const resolver = new PresetResolver()

	// Sync the resolved preset (from cookie) with appConfig immediately
	// This ensures useAppConfig() returns the correct preset during SSR
	const activePreset = resolver.getActivePreset()
	const appConfig = useAppConfig()
	if (activePreset && appConfig.katluxToolkit) {
		appConfig.katluxToolkit.activePreset = activePreset
	}

	// Log initialization in dev mode
	if (process.dev) {
		console.log('[Katlux] Preset system initialized')
		console.log(`[Katlux] Active preset: ${activePreset}`)
	}

	// Provide the resolver to the app (single provide statement)
	nuxtApp.provide('presetResolver', resolver)

	// In development mode, set up HMR for preset changes
	if (process.dev && import.meta.hot) {
		import.meta.hot.accept(() => {
			console.log('[Katlux] Preset files changed, clearing cache')
			resolver.clearCache()
		})
	}
})
