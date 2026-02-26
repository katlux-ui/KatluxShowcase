import { defineNuxtPlugin } from '#app'
import { TemplateResolver } from '../utils/TemplateResolver'

/**
 * NUIToolkit Template Plugin
 * 
 * This plugin initializes the template system on app startup:
 * - Creates the TemplateResolver singleton
 * - Discovers available templates
 * - Sets up template watchers in dev mode
 * - Provides global template utilities
 */
export default defineNuxtPlugin((nuxtApp) => {
	// Initialize the template resolver (per request for SSR safety)
	const resolver = new TemplateResolver()

	// Sync the resolved template (from cookie) with appConfig immediately
	// This ensures useAppConfig() returns the correct template during SSR
	const activeTemplate = resolver.getActiveTemplate()
	const appConfig = useAppConfig()
	if (activeTemplate && appConfig.katluxToolkit) {
		appConfig.katluxToolkit.activeTemplate = activeTemplate
	}

	// Log initialization in dev mode
	if (process.dev) {
		console.log('[NUIToolkit] Template system initialized')
		console.log(`[NUIToolkit] Active template: ${activeTemplate}`)
	}

	// Provide the resolver to the app (single provide statement)
	nuxtApp.provide('templateResolver', resolver)

	// In development mode, set up HMR for template changes
	if (process.dev && import.meta.hot) {
		import.meta.hot.accept(() => {
			console.log('[NUIToolkit] Template files changed, clearing cache')
			resolver.clearCache()
		})
	}
})
