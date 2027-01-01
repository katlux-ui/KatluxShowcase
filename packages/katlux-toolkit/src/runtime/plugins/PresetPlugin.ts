import { defineNuxtPlugin, useHead, useAppConfig, useState, useCookie, useRuntimeConfig } from '#app'
import { ref, watch } from 'vue'
import type { IKatluxRuntimeBridge, IKatluxToolkitPresetConfig } from '@katlux/toolkit/types'
import { PresetResolver } from '../utils/PresetResolver'
import { formatPresetAttribute, setKatluxBridge, syncDocumentPreset } from '../composables/useKatluxContext'

/**
 * Katlux Preset Plugin
 * 
 * This plugin initializes the preset system on app startup:
 * - Creates the PresetResolver singleton per-request
 * - Discovers available presets
 * - Provides global preset utilities with SSR request isolation
 */
export default defineNuxtPlugin((nuxtApp) => {
	// Bridge Nuxt #app composables into the shared Katlux runtime (stateless function refs only)
	setKatluxBridge({
		useAppConfig: useAppConfig as IKatluxRuntimeBridge['useAppConfig'],
		useState: useState as IKatluxRuntimeBridge['useState'],
		useCookie: useCookie as IKatluxRuntimeBridge['useCookie'],
		useRuntimeConfig: useRuntimeConfig as IKatluxRuntimeBridge['useRuntimeConfig'],
		useHead: useHead as IKatluxRuntimeBridge['useHead']
	})

	// Initialize the preset resolver (per request for SSR safety)
	const resolver = new PresetResolver()
	const appConfig = useAppConfig()
	const activePresetState = useState<string | string[]>('katlux-active-preset-state', () => resolver.getActivePreset())

	// Ensure appConfig stays synchronized with resolved initial preset (from cookie/SSR)
	if (appConfig?.katluxToolkit && activePresetState.value) {
		(appConfig.katluxToolkit as IKatluxToolkitPresetConfig).activePreset = activePresetState.value
	}

	// Reactive data-preset value — updated imperatively to avoid calling useHead in callbacks
	const currentPreset = ref(formatPresetAttribute(activePresetState.value))

	// Call useHead once in the synchronous plugin scope with a reactive ref
	useHead({
		htmlAttrs: {
			'data-preset': currentPreset
		}
	})

	// Ensure initial SSR/cookie preset stack applies dynamic CSS cascade ordering on client
	if (typeof document !== 'undefined') {
		syncDocumentPreset(activePresetState.value)
	}

	// Watch for changes in activePresetState at runtime (e.g. from a theme/preset switcher)
	watch(activePresetState, (newPreset) => {
		if (newPreset) {
			currentPreset.value = formatPresetAttribute(newPreset)
			if (typeof document !== 'undefined') {
				syncDocumentPreset(newPreset)
			}
			if (appConfig?.katluxToolkit && JSON.stringify(appConfig.katluxToolkit.activePreset) !== JSON.stringify(newPreset)) {
				(appConfig.katluxToolkit as IKatluxToolkitPresetConfig).activePreset = newPreset
			}
			nuxtApp.runWithContext(() => {
				resolver.setActivePreset(newPreset)
			})
		}
	})

	if (appConfig?.katluxToolkit) {
		watch(() => (appConfig.katluxToolkit as IKatluxToolkitPresetConfig | undefined)?.activePreset, (newPreset) => {
			if (newPreset) {
				currentPreset.value = formatPresetAttribute(newPreset)
				if (typeof document !== 'undefined') {
					syncDocumentPreset(newPreset)
				}
				if (JSON.stringify(activePresetState.value) !== JSON.stringify(newPreset)) {
					activePresetState.value = newPreset
				}
				nuxtApp.runWithContext(() => {
					resolver.setActivePreset(newPreset)
				})
			}
		})
	}

	// Provide the resolver to the app (single provide statement)
	nuxtApp.provide('presetResolver', resolver)

	// In development mode, set up HMR for preset changes
	if (import.meta.dev && import.meta.hot) {
		import.meta.hot.accept(() => {
			console.log('[Katlux] Preset files changed, clearing cache')
			resolver.clearCache()
		})
	}
})
